-- Tune v2: trim quiz to 5 dimensions (length, structure, emphasis, comparisons, vocabulary).
delete from public.questions where id not in (101, 102, 103, 104, 106);
update public.questions set sort = 5 where id = 106;
