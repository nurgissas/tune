-- Language-neutral wording so it never clashes with "Always reply in Korean".
update public.questions
set instruction_a = $$Use plain, everyday words and define any jargon in a few words.$$
where id = 106;
