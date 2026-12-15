const express = require('express'), Database = require('better-sqlite3'), crypto = require('crypto'), path = require('path');
const campus = require('./data/campus-routes.json');
const db = new Database(path.join(__dirname, 'buggygo_baru.db')); db.pragma('foreign_keys = ON');
const sha = s => crypto.createHash('sha256').update(s).digest('hex');

db.exec(`
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT NOT NULL, username TEXT UNIQUE NOT NULL, password TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN('driver','admin')));
CREATE TABLE IF NOT EXISTS vehicles(id INTEGER PRIMARY KEY, vehicle_code TEXT UNIQUE NOT NULL, plate_number TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'AVAILABLE' CHECK(status IN('AVAILABLE','MAINTENANCE')));
CREATE TABLE IF NOT EXISTS routes(id INTEGER PRIMARY KEY, name TEXT NOT NULL, color TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS stops(id INTEGER PRIMARY KEY, name TEXT NOT NULL, lat REAL NOT NULL, lng REAL NOT NULL);
CREATE TABLE IF NOT EXISTS route_stops(id INTEGER PRIMARY KEY, route_id INTEGER NOT NULL REFERENCES routes(id), stop_id INTEGER NOT NULL REFERENCES stops(id), stop_order INTEGER NOT NULL, UNIQUE(route_id, stop_order));
CREATE TABLE IF NOT EXISTS trips(id INTEGER PRIMARY KEY, vehicle_id INTEGER NOT NULL REFERENCES vehicles(id), driver_id INTEGER NOT NULL REFERENCES users(id), route_id INTEGER NOT NULL REFERENCES routes(id), start_time TEXT NOT NULL, end_time TEXT, status TEXT NOT NULL CHECK(status IN('ACTIVE','COMPLETED')));
CREATE TABLE IF NOT EXISTS vehicle_locations(id INTEGER PRIMARY KEY, trip_id INTEGER NOT NULL REFERENCES trips(id), lat REAL NOT NULL, lng REAL NOT NULL, recorded_at TEXT NOT NULL);
`);

if (!db.prepare('SELECT COUNT(*) c FROM users').get().c) {
  const u = db.prepare('INSERT INTO users(name,username,password,role) VALUES(?,?,?,?)');
  u.run('Pak Budi', 'driver1', sha('driver123'), 'driver'); u.run('Pak Andi', 'driver2', sha('driver123'), 'driver');
  const v = db.prepare('INSERT INTO vehicles(vehicle_code,plate_number,status) VALUES(?,?,?)');
  v.run('BG-01', 'L 1001 IT', 'AVAILABLE'); v.run('BG-02', 'L 1002 IT', 'AVAILABLE'); v.run('BG-03', 'L 1003 IT', 'MAINTENANCE');
}

// Upgrade the original two illustrative routes only when no trip history refers to them.
// Existing history is preserved; new proposed routes can coexist with legacy routes.
const columns=db.prepare('PRAGMA table_info(vehicle_locations)').all().map(c=>c.name);
if(!columns.includes('source')) db.exec("ALTER TABLE vehicle_locations ADD COLUMN source TEXT NOT NULL DEFAULT 'GPS'");
if(!columns.includes('progress_m')) db.exec("ALTER TABLE vehicle_locations ADD COLUMN progress_m REAL");
db.exec('BEGIN');
try {
  if(!db.prepare('SELECT COUNT(*) c FROM trips').get().c){
    const legacy=db.prepare("SELECT id FROM routes WHERE name IN ('Rute A: Gerbang - Perpustakaan - Teknik Kimia','Rute B: Gerbang - Asrama - Teknik Sipil')").all();
    for(const r of legacy){db.prepare('DELETE FROM route_stops WHERE route_id=?').run(r.id);db.prepare('DELETE FROM routes WHERE id=?').run(r.id);}
    db.exec('DELETE FROM stops WHERE id NOT IN (SELECT stop_id FROM route_stops)');
  }
  for(const def of campus.routes){
    let r=db.prepare('SELECT id FROM routes WHERE name=?').get(def.name);
    if(!r){
      const info=db.prepare('INSERT INTO routes(name,color) VALUES(?,?)').run(def.name,def.color);
      r={id:Number(info.lastInsertRowid)};
      for(const stop of def.stops){
        let found=db.prepare('SELECT id FROM stops WHERE name=? AND abs(lat-?)<0.00001 AND abs(lng-?)<0.00001').get(stop.name,stop.lat,stop.lng);
        if(!found) found={id:Number(db.prepare('INSERT INTO stops(name,lat,lng) VALUES(?,?,?)').run(stop.name,stop.lat,stop.lng).lastInsertRowid)};
        db.prepare('INSERT INTO route_stops(route_id,stop_id,stop_order) VALUES(?,?,?)').run(r.id,found.id,stop.stop_order);
      }
    }
  }
  db.exec('COMMIT');
}catch(e){db.exec('ROLLBACK');throw e;}

function routeData(id) {
  const r=db.prepare('SELECT * FROM routes WHERE id=?').get(id);
  if(!r)return null;
  const def=campus.routes.find(x=>x.name===r.name);
  const stops=db.prepare('SELECT s.id,s.name,s.lat,s.lng,rs.stop_order FROM route_stops rs JOIN stops s ON s.id=rs.stop_id WHERE rs.route_id=? ORDER BY rs.stop_order').all(r.id);
  if(!def)return {...r,code:r.name.split(':')[0].replace('Rute ',''),title:r.name.split(':').slice(1).join(':').trim(),stops,geometry:stops.map(s=>[s.lat,s.lng]),legacy:true};
  return {...r,code:def.code,title:def.title,geometry:def.geometry,distance_m:def.distance_m,source:def.source,stops:stops.map((s,i)=>({...s,distance_m:def.stops[i].distance_m,landmark:def.stops[i].landmark}))};
}

const app = express(); app.use(express.json()); app.use(express.static(path.join(__dirname,'../frontend/public')));
const sessions = new Map(), now = () => new Date().toISOString();
const err = (res, code, msg) => res.status(code).json({ error: msg });

// BR-05: hanya driver terdaftar. 401 jika belum login, 403 jika bukan driver
function driverOnly(req, res, next) {
  const user = sessions.get((req.headers.authorization || '').replace('Bearer ', ''));
  if (!user) return err(res, 401, 'Silakan login');
  if (user.role !== 'driver') return err(res, 403, 'Hanya driver yang dapat memulai perjalanan');
  req.user = user; next();
}
const km = (a, b, c, d) => { const R = 6371, t = x => x * Math.PI / 180, dl = t(c - a), dn = t(d - b);
  const h = Math.sin(dl / 2) ** 2 + Math.cos(t(a)) * Math.cos(t(c)) * Math.sin(dn / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
const SPEED_KMH = 15;
// BR-01 dan BR-02, dipakai di POST dan PUT
function checkVehicle(vehicleId, exceptTripId = 0) {
  const v = db.prepare('SELECT * FROM vehicles WHERE id=?').get(vehicleId);
  if (!v) return [404, 'Kendaraan tidak ditemukan'];
  if (v.status === 'MAINTENANCE') return [409, 'Kendaraan sedang dalam perawatan'];
  if (db.prepare("SELECT 1 FROM trips WHERE vehicle_id=? AND status='ACTIVE' AND id<>?").get(vehicleId, exceptTripId)) return [409, 'Kendaraan masih memiliki perjalanan aktif'];
}

app.post('/api/login', (req, res) => {
  const { username, password } = req.body || {};
  const u = db.prepare('SELECT * FROM users WHERE username=? AND password=?').get(username, sha(password || ''));
  if (!u) return err(res, 401, 'Username atau password salah');
  const token = crypto.randomUUID(); const user = { id: u.id, name: u.name, role: u.role }; sessions.set(token, user); res.json({ token, user });
});
app.get('/api/vehicles', (_, res) => res.json(db.prepare("SELECT v.*, CASE WHEN v.status='MAINTENANCE' THEN 'MAINTENANCE' WHEN EXISTS(SELECT 1 FROM trips t WHERE t.vehicle_id=v.id AND t.status='ACTIVE') THEN 'ACTIVE' ELSE 'AVAILABLE' END operational_status FROM vehicles v ORDER BY v.id").all()));
app.get('/api/routes', (_, res) => res.json(db.prepare('SELECT id FROM routes ORDER BY id').all().map(r=>routeData(r.id)).sort((a,b)=>Number(!!a.legacy)-Number(!!b.legacy)||a.id-b.id)));
app.get('/api/trips', (req, res) => {
  const where = req.query.driver_id ? 'WHERE t.driver_id=?' : '';
  res.json(db.prepare(`SELECT t.*, v.vehicle_code, r.name route_name, (SELECT COUNT(*) FROM vehicle_locations WHERE trip_id=t.id) location_count FROM trips t JOIN vehicles v ON v.id=t.vehicle_id JOIN routes r ON r.id=t.route_id ${where} ORDER BY t.id DESC`).all(...(where ? [req.query.driver_id] : [])));
});
// ETA: distance along the proposed roadway geometry, not straight-line distance.
function projectOnRoute(position,route){
  const path=route.geometry || [];
  let best={distance_m:Infinity,progress_m:0},cumulative=0;
  const cos=Math.cos(position.lat*Math.PI/180);
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],dx=(b[1]-a[1])*cos,dy=b[0]-a[0],px=(position.lng-a[1])*cos,py=position.lat-a[0];
    const t=Math.max(0,Math.min(1,(px*dx+py*dy)/(dx*dx+dy*dy||1)));
    const length=km(a[0],a[1],b[0],b[1])*1000;
    const offset=km(position.lat,position.lng,a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t)*1000;
    if(offset<best.distance_m)best={distance_m:offset,progress_m:cumulative+length*t};
    cumulative+=length;
  }
  return best;
}
app.get('/api/live', (_, res) => {
  const trips = db.prepare("SELECT t.id trip_id,t.vehicle_id,t.route_id,t.start_time,v.vehicle_code,v.plate_number,u.name driver_name FROM trips t JOIN vehicles v ON v.id=t.vehicle_id JOIN users u ON u.id=t.driver_id WHERE t.status='ACTIVE'").all();
  trips.forEach(t => {
    t.position=db.prepare('SELECT lat,lng,recorded_at,source,progress_m FROM vehicle_locations WHERE trip_id=? ORDER BY id DESC LIMIT 1').get(t.trip_id)||null;
    const route=routeData(t.route_id);
    t.etas=[];t.progress_pct=null;t.stale=false;t.off_route=false;
    if(!t.position||!route)return;
    t.stale=(Date.now()-Date.parse(t.position.recorded_at))>60000;
    const projection=projectOnRoute(t.position,route);
    t.off_route=projection.distance_m>120;
    const progress=t.position.source==='SIMULATION' && Number.isFinite(t.position.progress_m)?Math.max(0,Math.min(route.distance_m||0,t.position.progress_m)):projection.progress_m;
    if(route.distance_m)t.progress_pct=Math.round(Math.min(100,Math.max(0,progress/route.distance_m*100)));
    if(t.stale||t.off_route)return;
    t.etas=route.stops.map(s=>{
      const remaining=Number.isFinite(s.distance_m)?s.distance_m-progress:km(t.position.lat,t.position.lng,s.lat,s.lng)*1000;
      const status=remaining<-35?'passed':Math.abs(remaining)<=35?'arriving':'upcoming';
      return {stop_id:s.id,name:s.name,status,minutes:status==='passed'?null:status==='arriving'?0:Math.max(1,Math.ceil(Math.max(0,remaining)/1000/SPEED_KMH*60))};
    });
    t.next_stop_id=t.etas.find(e=>e.status!=='passed')?.stop_id||null;
  });
  res.json(trips);
});
app.post('/api/trips', driverOnly, (req, res) => {
  const { vehicle_id, route_id } = req.body || {};
  if (!vehicle_id || !route_id) return err(res, 400, 'vehicle_id dan route_id wajib diisi');
  if (!db.prepare('SELECT 1 FROM routes WHERE id=?').get(route_id)) return err(res, 404, 'Rute tidak ditemukan');
  const bad = checkVehicle(vehicle_id); if (bad) return err(res, bad[0], bad[1]);
  const info = db.prepare("INSERT INTO trips(vehicle_id,driver_id,route_id,start_time,status) VALUES(?,?,?,?,'ACTIVE')").run(vehicle_id, req.user.id, route_id, now());
  res.status(201).json(db.prepare('SELECT * FROM trips WHERE id=?').get(info.lastInsertRowid));
});
app.put('/api/trips/:id', driverOnly, (req, res) => {
  const t = db.prepare('SELECT * FROM trips WHERE id=?').get(req.params.id);
  if (!t) return err(res, 404, 'Perjalanan tidak ditemukan');
  if (t.driver_id !== req.user.id) return err(res, 403, 'Perjalanan ini milik driver lain');
  if (t.status === 'COMPLETED') return err(res, 409, 'Perjalanan sudah selesai');
  const vehicle_id = req.body.vehicle_id ?? t.vehicle_id, route_id = req.body.route_id ?? t.route_id, status = req.body.status ?? t.status;
  if (!db.prepare('SELECT 1 FROM routes WHERE id=?').get(route_id)) return err(res, 404, 'Rute tidak ditemukan');
  if (!['ACTIVE', 'COMPLETED'].includes(status)) return err(res, 400, 'Status tidak valid');
  if (status === 'ACTIVE') { const bad = checkVehicle(vehicle_id, t.id); if (bad) return err(res, bad[0], bad[1]); }
  db.prepare('UPDATE trips SET vehicle_id=?,route_id=?,status=?,end_time=? WHERE id=?').run(vehicle_id, route_id, status, status === 'COMPLETED' ? now() : null, t.id);
  res.json(db.prepare('SELECT * FROM trips WHERE id=?').get(t.id));
});
app.delete('/api/trips/:id', driverOnly, (req, res) => {
  const t = db.prepare('SELECT * FROM trips WHERE id=?').get(req.params.id);
  if (!t) return err(res, 404, 'Perjalanan tidak ditemukan');
  if (t.driver_id !== req.user.id) return err(res, 403, 'Perjalanan ini milik driver lain');
  if (db.prepare('SELECT 1 FROM vehicle_locations WHERE trip_id=?').get(t.id)) return err(res, 409, 'Perjalanan sudah punya riwayat lokasi GPS, tidak dapat dihapus');
  db.prepare('DELETE FROM trips WHERE id=?').run(t.id); res.json({ deleted: true });
});
// BR-03 dan BR-06
app.post('/api/trips/:id/locations', driverOnly, (req, res) => {
  const t = db.prepare('SELECT * FROM trips WHERE id=?').get(req.params.id);
  if (!t) return err(res, 404, 'Perjalanan tidak ditemukan');
  if (t.driver_id !== req.user.id) return err(res, 403, 'Perjalanan ini milik driver lain');
  if (t.status === 'COMPLETED') return err(res, 409, 'Perjalanan sudah selesai, lokasi GPS ditolak');
  if (t.status !== 'ACTIVE') return err(res, 409, 'Perjalanan tidak aktif, lokasi GPS ditolak');
  const { lat, lng, source, progress_m } = req.body || {};
  if (!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180) return err(res, 400, 'Koordinat GPS tidak valid');
  const mode=source==='SIMULATION'?'SIMULATION':'GPS';
  const route=routeData(t.route_id);
  const progress=mode==='SIMULATION'&&Number.isFinite(progress_m)&&route?.distance_m?Math.max(0,Math.min(route.distance_m,progress_m)):null;
  db.prepare('INSERT INTO vehicle_locations(trip_id,lat,lng,recorded_at,source,progress_m) VALUES(?,?,?,?,?,?)').run(t.id,lat,lng,now(),mode,progress);

  res.status(201).json({ ok: true });
});
// BR-04 ditegakkan oleh UNIQUE(route_id, stop_order). Pesan error dirapikan di sini.
app.use((e, _req, res, _next) => e.code === 'SQLITE_CONSTRAINT_UNIQUE'
  ? err(res, 409, 'Nomor urutan halte sudah dipakai di rute tersebut') : err(res, 500, 'Terjadi kesalahan server'));
const PORT=process.env.PORT||3000;
app.listen(PORT, () => console.log('BuggyGo ITS jalan di http://localhost:'+PORT));
