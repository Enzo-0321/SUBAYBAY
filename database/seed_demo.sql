-- =====================================================================
-- SUBAYBAY  -  OPTIONAL demo / test data  (run AFTER schema.sql + seed_accounts.sql)
-- Run it ONCE on a fresh schema; re-running duplicates the demo rows.
-- ---------------------------------------------------------------------
-- FOR TESTING ONLY.  Do NOT import this on your live InfinityFree site.
-- All people, phone numbers and e-mails below are FICTIONAL.
-- Dates are relative to the moment you import (NOW()), so the data always
-- looks current: ended activities, ones due soon, and one already past its
-- deadline but still accepting late reports.
-- Demo reports have no real file attached (the download link says so);
-- submit a real file as a secretary to test uploads and downloads.
-- =====================================================================

SET NAMES utf8mb4;
SET @now = NOW();
SET @admin = (SELECT id FROM users WHERE username = 'superadmin');

-- Officials: every barangay has a captain for the current and previous term;
-- Binanuaan and Poblacion have a full council.
INSERT INTO officials (barangay_id, full_name, position, committee, rank_no, term_range, phone, email) VALUES
  (1, 'Benita Hernandez', 'Barangay Captain', 'Overall Administration', NULL, '2023-2026', '0917-555-0037', 'captain.binanuaan@example.test'),
  (1, 'Carlos Pascual', 'Barangay Captain', 'Overall Administration', NULL, '2018-2023', NULL, NULL),
  (2, 'Dolores Yap', 'Barangay Captain', 'Overall Administration', NULL, '2023-2026', '0917-555-0074', 'captain.caawigan@example.test'),
  (2, 'Eduardo Fajardo', 'Barangay Captain', 'Overall Administration', NULL, '2018-2023', NULL, NULL),
  (3, 'Felisa Navarro', 'Barangay Captain', 'Overall Administration', NULL, '2023-2026', '0917-555-0111', 'captain.cahabaan@example.test'),
  (3, 'Gregorio Urbano', 'Barangay Captain', 'Overall Administration', NULL, '2018-2023', NULL, NULL),
  (4, 'Herminia Dizon', 'Barangay Captain', 'Overall Administration', NULL, '2023-2026', '0917-555-0148', 'captain.calintaan@example.test'),
  (4, 'Ignacio Lacson', 'Barangay Captain', 'Overall Administration', NULL, '2018-2023', NULL, NULL),
  (5, 'Josefina Santiago', 'Barangay Captain', 'Overall Administration', NULL, '2023-2026', '0917-555-0185', 'captain.delcarmen@example.test'),
  (5, 'Lorenzo Bautista', 'Barangay Captain', 'Overall Administration', NULL, '2018-2023', NULL, NULL),
  (6, 'Mercedes Ilagan', 'Barangay Captain', 'Overall Administration', NULL, '2023-2026', '0917-555-0222', 'captain.gabon@example.test'),
  (6, 'Nestor Quizon', 'Barangay Captain', 'Overall Administration', NULL, '2018-2023', NULL, NULL),
  (7, 'Oliva Zamora', 'Barangay Captain', 'Overall Administration', NULL, '2023-2026', '0917-555-0259', 'captain.itomang@example.test'),
  (7, 'Patricio Galang', 'Barangay Captain', 'Overall Administration', NULL, '2018-2023', NULL, NULL),
  (8, 'Rosario Ocampo', 'Barangay Captain', 'Overall Administration', NULL, '2023-2026', '0917-555-0296', 'captain.poblacion@example.test'),
  (8, 'Salvador Valdez', 'Barangay Captain', 'Overall Administration', NULL, '2018-2023', NULL, NULL),
  (9, 'Teresita Espiritu', 'Barangay Captain', 'Overall Administration', NULL, '2023-2026', '0917-555-0333', 'captain.sanfrancisco@example.test'),
  (9, 'Urbano Manalo', 'Barangay Captain', 'Overall Administration', NULL, '2018-2023', NULL, NULL),
  (10, 'Virginia Tolentino', 'Barangay Captain', 'Overall Administration', NULL, '2023-2026', '0917-555-0370', 'captain.sanisidro@example.test'),
  (10, 'Wilfredo Cabrera', 'Barangay Captain', 'Overall Administration', NULL, '2018-2023', NULL, NULL),
  (11, 'Yolanda Jacinto', 'Barangay Captain', 'Overall Administration', NULL, '2023-2026', '0917-555-0407', 'captain.sanjose@example.test'),
  (11, 'Zenaida Ramos', 'Barangay Captain', 'Overall Administration', NULL, '2018-2023', NULL, NULL),
  (12, 'Andres Alcantara', 'Barangay Captain', 'Overall Administration', NULL, '2023-2026', '0917-555-0444', 'captain.sannicolas@example.test'),
  (12, 'Bernardo Hernandez', 'Barangay Captain', 'Overall Administration', NULL, '2018-2023', NULL, NULL),
  (13, 'Corazon Pascual', 'Barangay Captain', 'Overall Administration', NULL, '2023-2026', '0917-555-0481', 'captain.santacruz@example.test'),
  (13, 'Danilo Yap', 'Barangay Captain', 'Overall Administration', NULL, '2018-2023', NULL, NULL),
  (14, 'Estrella Fajardo', 'Barangay Captain', 'Overall Administration', NULL, '2023-2026', '0917-555-0518', 'captain.santaelena@example.test'),
  (14, 'Fernando Navarro', 'Barangay Captain', 'Overall Administration', NULL, '2018-2023', NULL, NULL),
  (15, 'Gloria Urbano', 'Barangay Captain', 'Overall Administration', NULL, '2023-2026', '0917-555-0555', 'captain.santonino@example.test'),
  (15, 'Alberto Dizon', 'Barangay Captain', 'Overall Administration', NULL, '2018-2023', NULL, NULL),
  (1, 'Benita Lacson', 'Barangay Kagawad', 'Peace and Order', 1, '2023-2026', NULL, NULL),
  (1, 'Carlos Santiago', 'Barangay Kagawad', 'Health and Sanitation', 2, '2023-2026', NULL, NULL),
  (1, 'Dolores Bautista', 'Barangay Kagawad', 'Education', 3, '2023-2026', NULL, NULL),
  (1, 'Eduardo Ilagan', 'Barangay Kagawad', 'Infrastructure', 4, '2023-2026', NULL, NULL),
  (1, 'Felisa Quizon', 'Barangay Kagawad', 'Agriculture', 5, '2023-2026', NULL, NULL),
  (1, 'Gregorio Zamora', 'Barangay Kagawad', 'Finance and Budget', 6, '2023-2026', NULL, NULL),
  (1, 'Herminia Galang', 'Barangay Kagawad', 'Environmental Protection', 7, '2023-2026', NULL, NULL),
  (1, 'Ignacio Ocampo', 'Barangay Secretary', 'Records and Reporting', NULL, '2023-2026', '0918-555-0053', NULL),
  (1, 'Josefina Valdez', 'Barangay Treasurer', 'Finance', NULL, '2023-2026', NULL, NULL),
  (1, 'Lorenzo Espiritu', 'SK Chairperson', 'Youth Development', NULL, '2023-2026', NULL, NULL),
  (1, 'Mercedes Manalo', 'SK Kagawad', 'Youth Programs', 1, '2023-2026', NULL, NULL),
  (1, 'Nestor Tolentino', 'SK Kagawad', 'Youth Programs', 2, '2023-2026', NULL, NULL),
  (1, 'Oliva Cabrera', 'SK Kagawad', 'Youth Programs', 3, '2023-2026', NULL, NULL),
  (1, 'Patricio Jacinto', 'SK Kagawad', 'Youth Programs', 4, '2023-2026', NULL, NULL),
  (1, 'Rosario Ramos', 'SK Kagawad', 'Youth Programs', 5, '2023-2026', NULL, NULL),
  (1, 'Salvador Alcantara', 'SK Kagawad', 'Youth Programs', 6, '2023-2026', NULL, NULL),
  (1, 'Teresita Hernandez', 'SK Kagawad', 'Youth Programs', 7, '2023-2026', NULL, NULL),
  (1, 'Urbano Pascual', 'SK Secretary', NULL, NULL, '2023-2026', NULL, NULL),
  (1, 'Virginia Yap', 'SK Treasurer', NULL, NULL, '2023-2026', NULL, NULL),
  (8, 'Wilfredo Fajardo', 'Barangay Kagawad', 'Peace and Order', 1, '2023-2026', NULL, NULL),
  (8, 'Yolanda Navarro', 'Barangay Kagawad', 'Health and Sanitation', 2, '2023-2026', NULL, NULL),
  (8, 'Zenaida Urbano', 'Barangay Kagawad', 'Education', 3, '2023-2026', NULL, NULL),
  (8, 'Andres Dizon', 'Barangay Kagawad', 'Infrastructure', 4, '2023-2026', NULL, NULL),
  (8, 'Bernardo Lacson', 'Barangay Kagawad', 'Agriculture', 5, '2023-2026', NULL, NULL),
  (8, 'Corazon Santiago', 'Barangay Kagawad', 'Finance and Budget', 6, '2023-2026', NULL, NULL),
  (8, 'Danilo Bautista', 'Barangay Kagawad', 'Environmental Protection', 7, '2023-2026', NULL, NULL),
  (8, 'Estrella Ilagan', 'Barangay Secretary', 'Records and Reporting', NULL, '2023-2026', '0918-555-0424', NULL),
  (8, 'Fernando Quizon', 'Barangay Treasurer', 'Finance', NULL, '2023-2026', NULL, NULL),
  (8, 'Gloria Zamora', 'SK Chairperson', 'Youth Development', NULL, '2023-2026', NULL, NULL),
  (8, 'Alberto Galang', 'SK Kagawad', 'Youth Programs', 1, '2023-2026', NULL, NULL),
  (8, 'Benita Ocampo', 'SK Kagawad', 'Youth Programs', 2, '2023-2026', NULL, NULL),
  (8, 'Carlos Valdez', 'SK Kagawad', 'Youth Programs', 3, '2023-2026', NULL, NULL),
  (8, 'Dolores Espiritu', 'SK Kagawad', 'Youth Programs', 4, '2023-2026', NULL, NULL),
  (8, 'Eduardo Manalo', 'SK Kagawad', 'Youth Programs', 5, '2023-2026', NULL, NULL),
  (8, 'Felisa Tolentino', 'SK Kagawad', 'Youth Programs', 6, '2023-2026', NULL, NULL),
  (8, 'Gregorio Cabrera', 'SK Kagawad', 'Youth Programs', 7, '2023-2026', NULL, NULL),
  (8, 'Herminia Jacinto', 'SK Secretary', NULL, NULL, '2023-2026', NULL, NULL),
  (8, 'Ignacio Ramos', 'SK Treasurer', NULL, NULL, '2023-2026', NULL, NULL);

-- Activities (A1..A5) covering Monthly, Weekly, Yearly, and Normal frequencies
INSERT INTO activities (title, description, frequency, period_label, deadline_at, cutoff_at, status, recurrence_anchor_day, recurrence_next_created, created_by) VALUES
  ('Monthly Accomplishment Report', 'Summary of programs, projects and activities completed during the month. Attach the signed narrative report and photo documentation.', 'MONTHLY', DATE_FORMAT(DATE_SUB(@now, INTERVAL 1 MONTH),'%M %Y'), TIMESTAMP(DATE(DATE_ADD(@now, INTERVAL -35 DAY)), '17:00:00'), TIMESTAMP(DATE(DATE_ADD(@now, INTERVAL -28 DAY)), '17:00:00'), 'closed', DAY(DATE_ADD(@now, INTERVAL -35 DAY)), 1, @admin),
  ('Waste Collection Report', 'Monthly solid-waste collection and MRF diversion log, signed by the Barangay Captain.', 'MONTHLY', DATE_FORMAT(@now,'%M %Y'), TIMESTAMP(DATE(DATE_ADD(@now, INTERVAL 5 DAY)), '17:00:00'), TIMESTAMP(DATE(DATE_ADD(@now, INTERVAL 12 DAY)), '17:00:00'), 'open', DAY(DATE_ADD(@now, INTERVAL 5 DAY)), 0, @admin),
  ('Peace and Order Council Minutes', 'Weekly BPOC monitoring log and meeting minutes with the attendance sheet.', 'WEEKLY', CONCAT('Week of ', DATE_FORMAT(@now,'%b %e, %Y')), TIMESTAMP(DATE(DATE_ADD(@now, INTERVAL -2 DAY)), '17:00:00'), TIMESTAMP(DATE(DATE_ADD(@now, INTERVAL 5 DAY)), '17:00:00'), 'open', DAY(DATE_ADD(@now, INTERVAL -2 DAY)), 0, @admin),
  ('Annual Financial Utilization', 'Yearly statement of Barangay fund utilization, with the Treasurer''s certification.', 'YEARLY', CAST(YEAR(@now) AS CHAR), TIMESTAMP(DATE(DATE_ADD(@now, INTERVAL 20 DAY)), '17:00:00'), TIMESTAMP(DATE(DATE_ADD(@now, INTERVAL 27 DAY)), '17:00:00'), 'open', DAY(DATE_ADD(@now, INTERVAL 20 DAY)), 0, @admin),
  ('Clean-up Drive Report', 'One-time barangay clean-up drive documentation: geo-tagged before/after photos and attendance.', 'NORMAL', DATE_FORMAT(DATE_SUB(@now, INTERVAL 2 MONTH),'%M %Y'), TIMESTAMP(DATE(DATE_ADD(@now, INTERVAL -65 DAY)), '17:00:00'), TIMESTAMP(DATE(DATE_ADD(@now, INTERVAL -58 DAY)), '17:00:00'), 'open', DAY(DATE_ADD(@now, INTERVAL -65 DAY)), 0, @admin);
SET @a1 = (SELECT id FROM activities WHERE title = 'Monthly Accomplishment Report');
SET @a2 = (SELECT id FROM activities WHERE title = 'Waste Collection Report');
SET @a3 = (SELECT id FROM activities WHERE title = 'Peace and Order Council Minutes');
SET @a4 = (SELECT id FROM activities WHERE title = 'Annual Financial Utilization');
SET @a5 = (SELECT id FROM activities WHERE title = 'Clean-up Drive Report');

-- Assignments: A1,A2,A3,A5 -> all 15 barangays; A4 (yearly) -> the first 10
INSERT INTO activity_barangays (activity_id, barangay_id)
  SELECT a.id, b.id FROM activities a CROSS JOIN barangays b
  WHERE a.id IN (@a1, @a2, @a3, @a5) OR (a.id = @a4 AND b.id <= 10);

-- Reports in every state (file_path is a placeholder, so downloading says the file is missing)
INSERT INTO submissions (activity_id, barangay_id, submitted_by, file_name, file_path, file_size, notes, status,
                         submitted_at, sent_to_captain_at, captain_reviewed_at, dilg_reviewed_at, captain_remarks, dilg_remarks) VALUES
  (@a1, 1, (SELECT id FROM users WHERE role='secretary' AND barangay_id = 1), 'demo_report_a1.pdf', '00000000000000000000000000000000', 0, 'Demo submission (no file attached).', 'confirmed', DATE_ADD(@now, INTERVAL -888 HOUR), DATE_ADD(@now, INTERVAL -888 HOUR), DATE_ADD(@now, INTERVAL -864 HOUR), DATE_ADD(@now, INTERVAL -816 HOUR), NULL, NULL),
  (@a1, 2, (SELECT id FROM users WHERE role='secretary' AND barangay_id = 2), 'demo_report_a1.pdf', '00000000000000000000000000000000', 0, 'Demo submission (no file attached).', 'confirmed', DATE_ADD(@now, INTERVAL -720 HOUR), DATE_ADD(@now, INTERVAL -720 HOUR), DATE_ADD(@now, INTERVAL -696 HOUR), DATE_ADD(@now, INTERVAL -667 HOUR), NULL, NULL),
  (@a1, 3, (SELECT id FROM users WHERE role='secretary' AND barangay_id = 3), 'demo_report_a1.pdf', '00000000000000000000000000000000', 0, 'Demo submission (no file attached).', 'denied', DATE_ADD(@now, INTERVAL -864 HOUR), DATE_ADD(@now, INTERVAL -864 HOUR), DATE_ADD(@now, INTERVAL -840 HOUR), DATE_ADD(@now, INTERVAL -792 HOUR), NULL, 'Attached file is the wrong month. Please submit the correct report.'),
  (@a1, 4, (SELECT id FROM users WHERE role='secretary' AND barangay_id = 4), 'demo_report_a1.pdf', '00000000000000000000000000000000', 0, 'Demo submission (no file attached).', 'pending_dilg', DATE_ADD(@now, INTERVAL -816 HOUR), DATE_ADD(@now, INTERVAL -816 HOUR), DATE_ADD(@now, INTERVAL -792 HOUR), NULL, NULL, NULL),
  (@a1, 8, (SELECT id FROM users WHERE role='secretary' AND barangay_id = 8), 'demo_report_a1.pdf', '00000000000000000000000000000000', 0, 'Demo submission (no file attached).', 'confirmed', DATE_ADD(@now, INTERVAL -912 HOUR), DATE_ADD(@now, INTERVAL -912 HOUR), DATE_ADD(@now, INTERVAL -888 HOUR), DATE_ADD(@now, INTERVAL -843 HOUR), NULL, NULL),
  (@a1, 6, (SELECT id FROM users WHERE role='secretary' AND barangay_id = 6), 'demo_report_a1.pdf', '00000000000000000000000000000000', 0, 'Demo submission (no file attached).', 'confirmed', DATE_ADD(@now, INTERVAL -864 HOUR), DATE_ADD(@now, INTERVAL -864 HOUR), DATE_ADD(@now, INTERVAL -840 HOUR), DATE_ADD(@now, INTERVAL -816 HOUR), NULL, NULL),
  (@a5, 1, (SELECT id FROM users WHERE role='secretary' AND barangay_id = 1), 'demo_report_a5.pdf', '00000000000000000000000000000000', 0, 'Demo submission (no file attached).', 'confirmed', DATE_ADD(@now, INTERVAL -1680 HOUR), DATE_ADD(@now, INTERVAL -1680 HOUR), DATE_ADD(@now, INTERVAL -1656 HOUR), DATE_ADD(@now, INTERVAL -1608 HOUR), NULL, NULL),
  (@a5, 8, (SELECT id FROM users WHERE role='secretary' AND barangay_id = 8), 'demo_report_a5.pdf', '00000000000000000000000000000000', 0, 'Demo submission (no file attached).', 'confirmed', DATE_ADD(@now, INTERVAL -1632 HOUR), DATE_ADD(@now, INTERVAL -1632 HOUR), DATE_ADD(@now, INTERVAL -1608 HOUR), DATE_ADD(@now, INTERVAL -1584 HOUR), NULL, NULL),
  (@a5, 2, (SELECT id FROM users WHERE role='secretary' AND barangay_id = 2), 'demo_report_a5.pdf', '00000000000000000000000000000000', 0, 'Demo submission (no file attached).', 'confirmed', DATE_ADD(@now, INTERVAL -1584 HOUR), DATE_ADD(@now, INTERVAL -1584 HOUR), DATE_ADD(@now, INTERVAL -1560 HOUR), DATE_ADD(@now, INTERVAL -1536 HOUR), NULL, NULL),
  (@a2, 1, (SELECT id FROM users WHERE role='secretary' AND barangay_id = 1), 'demo_report_a2.pdf', '00000000000000000000000000000000', 0, 'Demo submission (no file attached).', 'pending_captain', DATE_ADD(@now, INTERVAL -26 HOUR), DATE_ADD(@now, INTERVAL -26 HOUR), NULL, NULL, NULL, NULL),
  (@a2, 8, (SELECT id FROM users WHERE role='secretary' AND barangay_id = 8), 'demo_report_a2.pdf', '00000000000000000000000000000000', 0, 'Demo submission (no file attached).', 'pending_dilg', DATE_ADD(@now, INTERVAL -50 HOUR), DATE_ADD(@now, INTERVAL -50 HOUR), DATE_ADD(@now, INTERVAL -40 HOUR), NULL, NULL, NULL),
  (@a2, 6, (SELECT id FROM users WHERE role='secretary' AND barangay_id = 6), 'demo_report_a2.pdf', '00000000000000000000000000000000', 0, 'Demo submission (no file attached).', 'returned', DATE_ADD(@now, INTERVAL -60 HOUR), DATE_ADD(@now, INTERVAL -60 HOUR), DATE_ADD(@now, INTERVAL -30 HOUR), NULL, 'Please attach the signed MRF diversion log.', NULL),
  (@a3, 8, (SELECT id FROM users WHERE role='secretary' AND barangay_id = 8), 'demo_report_a3.pdf', '00000000000000000000000000000000', 0, 'Demo submission (no file attached).', 'pending_captain', DATE_ADD(@now, INTERVAL -20 HOUR), DATE_ADD(@now, INTERVAL -20 HOUR), NULL, NULL, NULL, NULL),
  (@a3, 2, (SELECT id FROM users WHERE role='secretary' AND barangay_id = 2), 'demo_report_a3.pdf', '00000000000000000000000000000000', 0, 'Demo submission (no file attached).', 'confirmed', DATE_ADD(@now, INTERVAL -30 HOUR), DATE_ADD(@now, INTERVAL -30 HOUR), DATE_ADD(@now, INTERVAL -26 HOUR), DATE_ADD(@now, INTERVAL -3 HOUR), NULL, NULL);

-- Matching history events for the tracking timeline
INSERT INTO submission_events (submission_id, event_type, actor_id, remarks, created_at)
  SELECT id, 'submitted', submitted_by, NULL, submitted_at FROM submissions;
INSERT INTO submission_events (submission_id, event_type, actor_id, remarks, created_at)
  SELECT s.id, 'captain_approved', (SELECT id FROM users WHERE role='captain' AND barangay_id = s.barangay_id), s.captain_remarks, s.captain_reviewed_at
  FROM submissions s WHERE s.status IN ('pending_dilg','confirmed','denied');
INSERT INTO submission_events (submission_id, event_type, actor_id, remarks, created_at)
  SELECT s.id, 'captain_returned', (SELECT id FROM users WHERE role='captain' AND barangay_id = s.barangay_id), s.captain_remarks, s.captain_reviewed_at
  FROM submissions s WHERE s.status = 'returned';
INSERT INTO submission_events (submission_id, event_type, actor_id, remarks, created_at)
  SELECT id, IF(status = 'confirmed','dilg_confirmed','dilg_denied'), @admin, dilg_remarks, dilg_reviewed_at
  FROM submissions WHERE status IN ('confirmed','denied');

-- Announcements: public, for all barangays, targeted, and a draft
INSERT INTO updates (title, body, for_barangays, for_public, status, created_by, published_at) VALUES
  ('Reporting calendar update', 'The reporting calendar for this quarter is now available. Barangays are reminded that reports must be submitted on or before the deadline to earn full points.', 1, 1, 'published', @admin, DATE_SUB(@now, INTERVAL 3 DAY)),
  ('Updated documentation guidelines', 'Please attach geotagged before-and-after photos, merged into a single signed PDF, for all environmental compliance submissions.', 1, 0, 'published', @admin, DATE_SUB(@now, INTERVAL 10 DAY)),
  ('Orientation on public compliance summaries', 'A community orientation on how on-time, late and unvalidated submissions appear in the public summaries will be held at the municipal office.', 0, 1, 'published', @admin, DATE_SUB(@now, INTERVAL 40 DAY)),
  ('Reminder for Binanuaan and Poblacion', 'Please coordinate with the DILG office regarding the pending council rosters.', 1, 0, 'published', @admin, DATE_SUB(@now, INTERVAL 5 DAY)),
  ('Draft: Year-end reporting schedule', 'Draft schedule - not yet published.', 1, 0, 'draft', @admin, NULL);
SET @u4 = (SELECT id FROM updates WHERE title = 'Reminder for Binanuaan and Poblacion');
INSERT INTO update_recipients (update_id, barangay_id) VALUES (@u4, 1), (@u4, 8);
