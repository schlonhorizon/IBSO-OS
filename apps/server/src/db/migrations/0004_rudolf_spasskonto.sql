UPDATE `profiles`
SET `can_login` = 1, `is_fun` = 1, `is_admin` = 0, `pin_must_change` = 0
WHERE `slug` = 'rudolf';
