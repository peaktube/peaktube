-- More topics, then re-sort the whole list alphabetically now that it's long.
insert into public.topics (slug, name) values
  ('true-crime', 'True Crime'),
  ('mystery', 'Mystery & Unsolved'),
  ('internet-culture', 'Internet Culture'),
  ('comedy', 'Comedy'),
  ('business', 'Business'),
  ('psychology', 'Psychology'),
  ('language', 'Language'),
  ('geography', 'Geography'),
  ('cities', 'Cities & Architecture'),
  ('cars', 'Cars'),
  ('aviation', 'Aviation'),
  ('military', 'Military & War'),
  ('law', 'Law'),
  ('religion', 'Religion & Mythology'),
  ('animation', 'Animation');

update public.topics t set sort = s.n
from (select slug, row_number() over (order by name) n from public.topics) s
where t.slug = s.slug;
