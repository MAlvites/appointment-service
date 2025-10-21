CREATE DATABASE mysql_pe;
CREATE DATABASE mysql_cl;

USE mysql_pe;
CREATE TABLE appointments_pe (
  id INT AUTO_INCREMENT PRIMARY KEY,
  appointment_id VARCHAR(36) NOT NULL UNIQUE,
  insured_id VARCHAR(5),
  schedule_id INT,
  center_id INT,
  specialty_id INT,
  medic_id INT,
  date DATETIME,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  status TINYINT
);
USE mysql_cl;
CREATE TABLE appointments_cl (
  id INT AUTO_INCREMENT PRIMARY KEY,
  appointment_id VARCHAR(36) NOT NULL UNIQUE,
  insured_id VARCHAR(5),
  schedule_id INT,
  center_id INT,
  specialty_id INT,
  medic_id INT,
  date DATETIME,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  status TINYINT
);
