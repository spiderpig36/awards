UPDATE categories
SET types=json_array(CASE
  WHEN json_extract(types,'$[0]') IN ('text','image','video') THEN json_extract(types,'$[0]')
  ELSE 'text'
END)
WHERE json_array_length(types)<>1;
