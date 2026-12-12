-- =====================================================================
-- SUBAYBAY  -  Starter accounts (run AFTER schema.sql)
-- ---------------------------------------------------------------------
-- 1 super admin + 15 barangay captains + 15 barangay secretaries
--
--   Username pattern : superadmin | captain_<barangay> | secretary_<barangay>
--                      e.g. captain_poblacion, secretary_santonino
--   Starting password: ChangeMe@2026   (every account)
--
-- Safe to re-run: accounts that already exist (same username) are left
-- untouched, so it never resets a password someone has already changed.
--
-- Every account is flagged must_change_password = 1, so when
-- api/config.php has 'env' => 'production' the user is forced to pick a
-- new password on first sign-in. On a public site, sign in as
-- superadmin FIRST, change its password, then use Account -> Reset
-- Password to hand out a different temporary password per barangay.
-- =====================================================================

SET NAMES utf8mb4;

INSERT INTO users (username, password_hash, full_name, email, role, barangay_id, status, must_change_password) VALUES
  ('superadmin', '$2y$10$uzUR4g3G3UuinzL0b6mCEOcV5aMHSc/0Hm1vQCVwffFMxW..mSRZm', 'DILG Municipal Head', NULL, 'super-admin', NULL, 'active', 1),
  ('captain_binanuaan', '$2y$10$ds7Xz.if8bWHTjZsIYA4vuWtVE6Si0BbJw8hNpJjilN13touD4bky', 'Brgy. Captain - Binanuaan', NULL, 'captain', 1, 'active', 1),
  ('secretary_binanuaan', '$2y$10$IWmsQgpBtQZaZv6CHHAc/O3fBMCgsMvOaWpiB51Umpt4RQF.9MnXa', 'Brgy. Secretary - Binanuaan', NULL, 'secretary', 1, 'active', 1),
  ('captain_caawigan', '$2y$10$PzhrCwCHreLoabC/plcnwu2FhyBr7zuCQUZbsfZXvAKMLI27jsfSW', 'Brgy. Captain - Caawigan', NULL, 'captain', 2, 'active', 1),
  ('secretary_caawigan', '$2y$10$dSuAWrFiexXu6YM08J8ELu7w5PmIbcvfOCw3nHgO96ZEC4kz.njzi', 'Brgy. Secretary - Caawigan', NULL, 'secretary', 2, 'active', 1),
  ('captain_cahabaan', '$2y$10$cXw.rfRVSMPMnctRaO0JA.K23SwyuS.vkBwitkKhCvGaPTV5j/foO', 'Brgy. Captain - Cahabaan', NULL, 'captain', 3, 'active', 1),
  ('secretary_cahabaan', '$2y$10$a0yrv7HOHuE/lXnaM6WLw.ABJIvyw2TCmDSItPn1UFa4du1emroB2', 'Brgy. Secretary - Cahabaan', NULL, 'secretary', 3, 'active', 1),
  ('captain_calintaan', '$2y$10$q/SGQcCwn6wkh4SD.wlaPOF6lW6h38DkMMJK2KTJ/.8SrrSvzSg5m', 'Brgy. Captain - Calintaan', NULL, 'captain', 4, 'active', 1),
  ('secretary_calintaan', '$2y$10$frzDAaaFIulra51w8irrHu39aTjKG8PSs5HKbmyj6NdZMMzX2mqFe', 'Brgy. Secretary - Calintaan', NULL, 'secretary', 4, 'active', 1),
  ('captain_delcarmen', '$2y$10$yYl0pg12/Q1z2MI.DM1X/OKqjLSuOZpMa3ppG8Ja675MH8gnglufG', 'Brgy. Captain - Del Carmen', NULL, 'captain', 5, 'active', 1),
  ('secretary_delcarmen', '$2y$10$ZkMaIJkiTfR8y6i6TmL.mOK4vUKTbNDFk97UobnneFNdAh7SpNOO2', 'Brgy. Secretary - Del Carmen', NULL, 'secretary', 5, 'active', 1),
  ('captain_gabon', '$2y$10$wnb6jj25UCVRbu8TpMkiGu6DxUX7LMjho5lXdeMqeX0x3QUgoQwkG', 'Brgy. Captain - Gabon', NULL, 'captain', 6, 'active', 1),
  ('secretary_gabon', '$2y$10$IzcujurTglJeix.33.R3q.0B0z5rlozRsVhBv2gA2T82JFYpKVxwO', 'Brgy. Secretary - Gabon', NULL, 'secretary', 6, 'active', 1),
  ('captain_itomang', '$2y$10$RXkt3oBbkgS.q2.1j5wQi.WG8DfUFyfgbfHoDXDrKMwn8TgztdRxG', 'Brgy. Captain - Itomang', NULL, 'captain', 7, 'active', 1),
  ('secretary_itomang', '$2y$10$YaMXs9frkRDc17idANztauImkHbPb.WWtaLnKCEhO31DYXLuKO5sO', 'Brgy. Secretary - Itomang', NULL, 'secretary', 7, 'active', 1),
  ('captain_poblacion', '$2y$10$XezHaicE0ezG4svM1i7JsegxoW2f0Zs0TV1pZ1PW2mh2.V.OU8vWe', 'Brgy. Captain - Poblacion', NULL, 'captain', 8, 'active', 1),
  ('secretary_poblacion', '$2y$10$BJxg03wLIEBYX0eZTIcbGOiPIpv98s2bRlkJ72n6BB.GNRY236m6S', 'Brgy. Secretary - Poblacion', NULL, 'secretary', 8, 'active', 1),
  ('captain_sanfrancisco', '$2y$10$WKzaaHF.MlPTbUCpVtxGre/leykwMrKfR5WhinH32/0maD3ztXQee', 'Brgy. Captain - San Francisco', NULL, 'captain', 9, 'active', 1),
  ('secretary_sanfrancisco', '$2y$10$wZriYYzooMsOhY.f/ELPOutgHClxU76URSdXUytUbYMLEY0cb1w7S', 'Brgy. Secretary - San Francisco', NULL, 'secretary', 9, 'active', 1),
  ('captain_sanisidro', '$2y$10$xWtMQVIKz3VBuedFx8Gu7uz5gm6DrJYbbonieqkDTRj89Q1R3XZDG', 'Brgy. Captain - San Isidro', NULL, 'captain', 10, 'active', 1),
  ('secretary_sanisidro', '$2y$10$c.XehPByuzcxs/pgCu6B..nP235mPASLkpXREG5TR/9aKs2H4aTXO', 'Brgy. Secretary - San Isidro', NULL, 'secretary', 10, 'active', 1),
  ('captain_sanjose', '$2y$10$fY8NVxhvJgmp.3RxvT9AHeZN.8CK1d0weGd8ctIg7l15.1U7fDA1q', 'Brgy. Captain - San Jose', NULL, 'captain', 11, 'active', 1),
  ('secretary_sanjose', '$2y$10$pkzCzJQ.dmMasymyEVw71u3YzQGsTSTStOFqokyB4mbe2Og9.J9o.', 'Brgy. Secretary - San Jose', NULL, 'secretary', 11, 'active', 1),
  ('captain_sannicolas', '$2y$10$fUo4okuWQFosoBA7RVlmhOL0nihIkAkv/Dra3NGbMA1nR8UoI7KLO', 'Brgy. Captain - San Nicolas', NULL, 'captain', 12, 'active', 1),
  ('secretary_sannicolas', '$2y$10$IJ0TeCaBbXKt6yhzfGCA7.T18iWNQlHho7nO/AEux3NXyZUz4GFLu', 'Brgy. Secretary - San Nicolas', NULL, 'secretary', 12, 'active', 1),
  ('captain_santacruz', '$2y$10$FXIY4cuB/LCULpXdwps2n.aUAZdO1Z56hVaGP21UjoWM7qitAMRXG', 'Brgy. Captain - Santa Cruz', NULL, 'captain', 13, 'active', 1),
  ('secretary_santacruz', '$2y$10$pDzgG.Jo5rz.MkU.EoEP7uCLFJ9xj5xrlYRbTUKMVHx2JJPJkiIWi', 'Brgy. Secretary - Santa Cruz', NULL, 'secretary', 13, 'active', 1),
  ('captain_santaelena', '$2y$10$dowqBFAVvrvL/DyuVzbOj.bu/koUeBG2mmzpBBoJ/GwJV4K9vzzum', 'Brgy. Captain - Santa Elena', NULL, 'captain', 14, 'active', 1),
  ('secretary_santaelena', '$2y$10$ZItpiYmAVzxoXoeQ0EY97.TuOkPvVuIyLc0twIVnnP1iYIZVMH5yi', 'Brgy. Secretary - Santa Elena', NULL, 'secretary', 14, 'active', 1),
  ('captain_santonino', '$2y$10$.nk7AeMTZrb.EO72l1j/g.TwOfEfmE5tAPNPZx/LUxa11ZnP5Kh6q', 'Brgy. Captain - Santo Niño', NULL, 'captain', 15, 'active', 1),
  ('secretary_santonino', '$2y$10$XuJ3uqtgiJmkCNFuwgi5PuW9WbuKOj1nB4iqNRCTSWGt1Ih0VkJmi', 'Brgy. Secretary - Santo Niño', NULL, 'secretary', 15, 'active', 1)
ON DUPLICATE KEY UPDATE username = username;
