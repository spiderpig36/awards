INSERT OR IGNORE INTO ceremony_members(ceremonyId,userId)
SELECT 1,id FROM users
WHERE EXISTS(SELECT 1 FROM ceremony WHERE id=1);
