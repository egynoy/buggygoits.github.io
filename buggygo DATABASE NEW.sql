CREATE DATABASE IF NOT EXISTS buggygo CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE buggygo;
SET FOREIGN_KEY_CHECKS=0;

DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS vehicles;
DROP TABLE IF EXISTS routes;
DROP TABLE IF EXISTS stops;
DROP TABLE IF EXISTS route_stops;
DROP TABLE IF EXISTS trips;
DROP TABLE IF EXISTS vehicle_locations;

CREATE TABLE users (
  id INT NOT NULL AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL,
  username VARCHAR(50) NOT NULL,
  password VARCHAR(255) NOT NULL,
  role ENUM('driver','admin') NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_username (username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
SHOW TABLES;

CREATE TABLE vehicles (
  id INT NOT NULL AUTO_INCREMENT,
  vehicle_code VARCHAR(50) NOT NULL,
  plate_number VARCHAR(20) NOT NULL,
  status ENUM('AVAILABLE','MAINTENANCE') NOT NULL DEFAULT 'AVAILABLE',
  PRIMARY KEY (id),
  UNIQUE KEY uq_vehicles_code (vehicle_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
SHOW TABLES;

CREATE TABLE routes (
  id INT NOT NULL AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL,
  color VARCHAR(20) NOT NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE stops (
  id INT NOT NULL AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL,
  lat DOUBLE NOT NULL,
  lng DOUBLE NOT NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE route_stops (
  id INT NOT NULL AUTO_INCREMENT,
  route_id INT NOT NULL,
  stop_id INT NOT NULL,
  stop_order INT NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_route_order (route_id, stop_order),
  CONSTRAINT fk_rs_route FOREIGN KEY (route_id) REFERENCES routes(id),
  CONSTRAINT fk_rs_stop FOREIGN KEY (stop_id) REFERENCES stops(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE trips (
  id INT NOT NULL AUTO_INCREMENT,
  vehicle_id INT NOT NULL,
  driver_id INT NOT NULL,
  route_id INT NOT NULL,
  start_time VARCHAR(40) NOT NULL,
  end_time VARCHAR(40) NULL,
  status ENUM('ACTIVE','COMPLETED') NOT NULL,
  PRIMARY KEY (id),
  CONSTRAINT fk_trip_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles(id),
  CONSTRAINT fk_trip_driver FOREIGN KEY (driver_id) REFERENCES users(id),
  CONSTRAINT fk_trip_route FOREIGN KEY (route_id) REFERENCES routes(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE vehicle_locations (
  id INT NOT NULL AUTO_INCREMENT,
  trip_id INT NOT NULL,
  lat DOUBLE NOT NULL,
  lng DOUBLE NOT NULL,
  recorded_at VARCHAR(40) NOT NULL,
  source VARCHAR(20) NOT NULL DEFAULT 'GPS',
  progress_m DOUBLE NULL,
  PRIMARY KEY (id),
  KEY idx_loc_trip (trip_id, recorded_at),
  CONSTRAINT fk_loc_trip FOREIGN KEY (trip_id) REFERENCES trips(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO users (id, name, username, password, role) VALUES
  (1, 'Pak Budi', 'driver1', '494d022492052a06f8f81949639a1d148c1051fa3d4e4688fbd96efe649cd382', 'driver'),
  (2, 'Pak Andi', 'driver2', '494d022492052a06f8f81949639a1d148c1051fa3d4e4688fbd96efe649cd382', 'driver');

INSERT INTO vehicles (id, vehicle_code, plate_number, status) VALUES
  (1, 'BG-01', 'L 1001 IT', 'AVAILABLE'),
  (2, 'BG-02', 'L 1002 IT', 'AVAILABLE'),
  (3, 'BG-03', 'L 1003 IT', 'MAINTENANCE');

INSERT INTO routes (id, name, color) VALUES
  (1, 'Rute A: Pusat Kampus', '#155bdc'),
  (2, 'Rute B: Asrama & Fasilitas', '#d69a0a'),
  (3, 'Rute C: Teknologi & Riset', '#00857d');

INSERT INTO stops (id, name, lat, lng) VALUES
  (1, 'Bundaran ITS', -7.278941, 112.790371),
  (2, 'Teknik Lingkungan', -7.280415, 112.792936),
  (3, 'Rektorat', -7.28155, 112.79432),
  (4, 'Masjid Manarul Ilmi', -7.282376, 112.792771),
  (5, 'Asrama Mahasiswa', -7.288285, 112.79284),
  (6, 'GOR ITS', -7.286823, 112.793238),
  (7, 'Kantin Pusat', -7.284102, 112.793797),
  (8, 'Pusat Robotika', -7.276632, 112.797994),
  (9, 'Pusat Riset', -7.28108, 112.797504),
  (10, 'Teknik Kimia', -7.282519, 112.796703),
  (11, 'Perpustakaan ITS', -7.282038, 112.79562);

INSERT INTO route_stops (id, route_id, stop_id, stop_order) VALUES
  (1, 1, 1, 1),
  (2, 1, 2, 2),
  (3, 1, 3, 3),
  (4, 1, 4, 4),
  (5, 2, 5, 1),
  (6, 2, 6, 2),
  (7, 2, 7, 3),
  (8, 2, 3, 4),
  (9, 3, 8, 1),
  (10, 3, 9, 2),
  (11, 3, 10, 3),
  (12, 3, 11, 4);

SET FOREIGN_KEY_CHECKS=1;

SELECT * FROM route_stops;
SELECT * FROM routes;
SELECT * FROM stops;
SELECT * FROM trips;
SELECT * FROM users;
SELECT * FROM vehicle_locations;
SELECT * FROM vehicles;

UPDATE users
SET password = 'driver123'
WHERE id > 0;



