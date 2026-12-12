-- =====================================================================
-- SUBAYBAY  -  Database schema (MySQL 5.7+ / MariaDB 10.3+)
-- ---------------------------------------------------------------------
-- HOW TO IMPORT
--   XAMPP        : phpMyAdmin -> create database `subaybay_db` (utf8mb4_unicode_ci)
--                  -> select it -> Import -> choose this file.
--   InfinityFree : Client Area -> MySQL Databases -> create a database
--                  -> open phpMyAdmin -> select that database -> Import.
--                  (Do NOT run CREATE DATABASE there; InfinityFree creates it
--                   for you with a prefixed name like if0_12345678_subaybay.)
--
-- This file only creates tables and the 15 barangays (reference data the
-- system cannot work without). Accounts come from seed_accounts.sql.
-- Safe to re-run: it drops and recreates the tables (all data is lost!).
--
-- Import order : schema.sql -> seed_accounts.sql -> (optional) seed_demo.sql
-- =====================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS update_recipients;
DROP TABLE IF EXISTS updates;
DROP TABLE IF EXISTS submission_events;
DROP TABLE IF EXISTS submissions;
DROP TABLE IF EXISTS activity_barangays;
DROP TABLE IF EXISTS activities;
DROP TABLE IF EXISTS officials;
DROP TABLE IF EXISTS login_attempts;
DROP TABLE IF EXISTS account_creation_requests;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS barangays;

SET FOREIGN_KEY_CHECKS = 1;

-- ---------------------------------------------------------------------
-- barangays : the 15 barangays of Talisay, Camarines Norte
-- ---------------------------------------------------------------------
CREATE TABLE barangays (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name        VARCHAR(80)  NOT NULL,
  created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_barangays_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- users : super admin (DILG), barangay captains, barangay secretaries
-- ---------------------------------------------------------------------
CREATE TABLE users (
  id                    INT UNSIGNED NOT NULL AUTO_INCREMENT,
  username              VARCHAR(60)  NOT NULL,
  password_hash         VARCHAR(255) NOT NULL,
  full_name             VARCHAR(120) NOT NULL,
  email                 VARCHAR(150) NULL,
  role                  ENUM('super-admin','captain','secretary') NOT NULL,
  barangay_id           INT UNSIGNED NULL,
  status                ENUM('active','inactive') NOT NULL DEFAULT 'active',
  must_change_password  TINYINT(1)   NOT NULL DEFAULT 1,
  last_login_at         DATETIME     NULL,
  created_at            TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at            TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_username (username),
  UNIQUE KEY uq_users_barangay_role (barangay_id, role),
  KEY idx_users_barangay (barangay_id),
  CONSTRAINT fk_users_barangay FOREIGN KEY (barangay_id) REFERENCES barangays (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- account_creation_requests : a barangay asks the Super Admin to create
--   the missing Captain / Secretary account for its position
-- ---------------------------------------------------------------------
CREATE TABLE account_creation_requests (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  barangay_id   INT UNSIGNED NOT NULL,
  role          ENUM('captain','secretary') NOT NULL,
  full_name     VARCHAR(120) NOT NULL,
  requested_by  INT UNSIGNED NULL,
  status        ENUM('pending','fulfilled','declined') NOT NULL DEFAULT 'pending',
  created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_request_position (barangay_id, role, status),
  KEY idx_request_user (requested_by),
  CONSTRAINT fk_account_request_barangay FOREIGN KEY (barangay_id) REFERENCES barangays (id),
  CONSTRAINT fk_account_request_user FOREIGN KEY (requested_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- login_attempts : failed sign-ins, used to slow down password guessing
-- ---------------------------------------------------------------------
CREATE TABLE login_attempts (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  username      VARCHAR(60)  NOT NULL,
  ip_address    VARCHAR(45)  NOT NULL,
  attempted_at  DATETIME     NOT NULL,
  PRIMARY KEY (id),
  KEY idx_attempts_user (username, ip_address, attempted_at),
  KEY idx_attempts_ip (ip_address, attempted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- officials : barangay + SK officials (managed by each Barangay Secretary)
-- ---------------------------------------------------------------------
CREATE TABLE officials (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  barangay_id   INT UNSIGNED NOT NULL,
  full_name     VARCHAR(120) NOT NULL,
  position      ENUM('Barangay Captain','Barangay Kagawad','Barangay Secretary','Barangay Treasurer',
                     'SK Chairperson','SK Kagawad','SK Secretary','SK Treasurer') NOT NULL,
  committee     VARCHAR(120) NULL,
  rank_no       TINYINT UNSIGNED NULL,               -- 1-7, Kagawad / SK Kagawad only
  term_range    VARCHAR(9)   NOT NULL,               -- e.g. 2023-2026
  phone         VARCHAR(40)  NULL,                   -- shown on the public roster
  email         VARCHAR(150) NULL,                   -- shown on the public roster
  photo_name    VARCHAR(255) NULL,                   -- original portrait filename
  photo_path    VARCHAR(80)  NULL,                   -- random name inside api/storage/uploads
  created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_officials_barangay_term (barangay_id, term_range),
  CONSTRAINT fk_officials_barangay FOREIGN KEY (barangay_id) REFERENCES barangays (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- activities : reporting requirements created by the DILG Super Admin
--   deadline_at : on-time deadline  (confirmed on time  = 1.0 point)
--   cutoff_at   : hard cut-off      (confirmed late     = 0.5 point,
--                                    nothing by cut-off = 0 points)
-- ---------------------------------------------------------------------
CREATE TABLE activities (
  id                       INT UNSIGNED NOT NULL AUTO_INCREMENT,
  title                    VARCHAR(150) NOT NULL,
  description              TEXT         NOT NULL,
  attachment_name          VARCHAR(255) NULL,
  attachment_path          VARCHAR(80)  NULL,                   -- random name inside api/storage/uploads
  frequency                ENUM('MONTHLY','WEEKLY','YEARLY','NORMAL') NOT NULL,
  period_label             VARCHAR(60)  NOT NULL,               -- e.g. "November 2026", "Week of Nov 2, 2026", "2026"
  deadline_at              DATETIME     NOT NULL,
  cutoff_at                DATETIME     NOT NULL,
  status                   ENUM('open','closed') NOT NULL DEFAULT 'open',
  recurrence_parent_id     INT UNSIGNED NULL,                   -- root activity id for recurring series
  recurrence_anchor_day    TINYINT UNSIGNED NULL,               -- original day-of-month (1-31) for month-end / leap-year handling
  recurrence_end_date      DATE NULL,                           -- inclusive last scheduled deadline
  recurrence_next_created  TINYINT(1)   NOT NULL DEFAULT 0,     -- 1 once the next occurrence has been generated
  is_cancelled             TINYINT(1)   NOT NULL DEFAULT 0,     -- 1 if stopped/cancelled/deactivated
  created_by               INT UNSIGNED NULL,
  created_at               TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at               TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_activity_recurrence (recurrence_parent_id, deadline_at),
  KEY idx_activities_deadline (deadline_at),
  KEY idx_activities_period (period_label),
  KEY idx_activities_recurrence (frequency, status, is_cancelled, recurrence_next_created, cutoff_at),
  CONSTRAINT fk_activities_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_activities_parent FOREIGN KEY (recurrence_parent_id) REFERENCES activities (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- which barangays must report on which activity
CREATE TABLE activity_barangays (
  activity_id  INT UNSIGNED NOT NULL,
  barangay_id  INT UNSIGNED NOT NULL,
  PRIMARY KEY (activity_id, barangay_id),
  KEY idx_ab_barangay (barangay_id),
  CONSTRAINT fk_ab_activity FOREIGN KEY (activity_id) REFERENCES activities (id) ON DELETE CASCADE,
  CONSTRAINT fk_ab_barangay FOREIGN KEY (barangay_id) REFERENCES barangays (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- submissions : one report per (activity, barangay)
--   pending_captain -> (captain approves) -> pending_dilg -> confirmed
--                   -> (captain returns)  -> returned  -> secretary resubmits
--                                            pending_dilg -> (DILG denies) -> denied -> secretary resubmits
-- submitted_at is the FIRST submission time and decides on-time vs late.
-- ---------------------------------------------------------------------
CREATE TABLE submissions (
  id                    INT UNSIGNED NOT NULL AUTO_INCREMENT,
  activity_id           INT UNSIGNED NOT NULL,
  barangay_id           INT UNSIGNED NOT NULL,
  submitted_by          INT UNSIGNED NULL,
  file_name             VARCHAR(255) NOT NULL,        -- original name shown to users
  file_path             VARCHAR(80)  NOT NULL,        -- random name inside api/storage/uploads
  file_size             INT UNSIGNED NOT NULL DEFAULT 0,
  notes                 TEXT         NULL,
  status                ENUM('pending_captain','returned','pending_dilg','confirmed','denied')
                        NOT NULL DEFAULT 'pending_captain',
  captain_remarks       TEXT         NULL,
  dilg_remarks          TEXT         NULL,
  submitted_at          DATETIME     NOT NULL,
  sent_to_captain_at    DATETIME     NOT NULL,        -- latest (re)submission by the secretary
  captain_reviewed_at   DATETIME     NULL,
  dilg_reviewed_at      DATETIME     NULL,
  created_at            TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at            TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_submission_unit (activity_id, barangay_id),
  KEY idx_submissions_status (status),
  KEY idx_submissions_barangay (barangay_id),
  CONSTRAINT fk_sub_activity FOREIGN KEY (activity_id) REFERENCES activities (id) ON DELETE CASCADE,
  CONSTRAINT fk_sub_barangay FOREIGN KEY (barangay_id) REFERENCES barangays (id),
  CONSTRAINT fk_sub_user     FOREIGN KEY (submitted_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- history of every step of a report (powers the tracking timeline)
CREATE TABLE submission_events (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  submission_id  INT UNSIGNED NOT NULL,
  event_type     ENUM('submitted','resubmitted','captain_approved','captain_returned',
                      'dilg_confirmed','dilg_denied') NOT NULL,
  actor_id       INT UNSIGNED NULL,
  remarks        TEXT         NULL,
  created_at     DATETIME     NOT NULL,
  PRIMARY KEY (id),
  KEY idx_events_submission (submission_id, created_at),
  CONSTRAINT fk_events_submission FOREIGN KEY (submission_id) REFERENCES submissions (id) ON DELETE CASCADE,
  CONSTRAINT fk_events_actor      FOREIGN KEY (actor_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- updates : announcements written by the Super Admin
--   for_barangays : visible to barangay accounts (all, or only update_recipients)
--   for_public    : visible on the public viewer page
-- ---------------------------------------------------------------------
CREATE TABLE updates (
  id               INT UNSIGNED NOT NULL AUTO_INCREMENT,
  title            VARCHAR(200) NOT NULL,
  body             TEXT         NOT NULL,
  for_barangays    TINYINT(1)   NOT NULL DEFAULT 1,
  for_public       TINYINT(1)   NOT NULL DEFAULT 0,
  status           ENUM('draft','published') NOT NULL DEFAULT 'draft',
  attachment_name  VARCHAR(255) NULL,
  attachment_path  VARCHAR(80)  NULL,
  created_by       INT UNSIGNED NULL,
  published_at     DATETIME     NULL,
  created_at       TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_updates_status (status, published_at),
  CONSTRAINT fk_updates_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- empty = all barangays; rows = only those barangays
CREATE TABLE update_recipients (
  update_id    INT UNSIGNED NOT NULL,
  barangay_id  INT UNSIGNED NOT NULL,
  PRIMARY KEY (update_id, barangay_id),
  KEY idx_ur_barangay (barangay_id),
  CONSTRAINT fk_ur_update   FOREIGN KEY (update_id)   REFERENCES updates (id) ON DELETE CASCADE,
  CONSTRAINT fk_ur_barangay FOREIGN KEY (barangay_id) REFERENCES barangays (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- Reference data: the 15 barangays of Talisay, Camarines Norte
-- ---------------------------------------------------------------------
INSERT INTO barangays (id, name) VALUES
  (1,  'Binanuaan'),   (2,  'Caawigan'),   (3,  'Cahabaan'),
  (4,  'Calintaan'),   (5,  'Del Carmen'), (6,  'Gabon'),
  (7,  'Itomang'),     (8,  'Poblacion'),  (9,  'San Francisco'),
  (10, 'San Isidro'),  (11, 'San Jose'),   (12, 'San Nicolas'),
  (13, 'Santa Cruz'),  (14, 'Santa Elena'),(15, 'Santo Niño');
