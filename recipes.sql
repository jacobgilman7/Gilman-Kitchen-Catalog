-- Gilman Kitchen Catalog: Jacob's childhood favorites, into Handed Down (Dec 20). Run once, after setup.sql.
-- New, empty query in SQL Editor, paste, press Run, look for "Success". Skips any dish already on the list.
update recipes set title = 'Oh Henry bars' where lower(title) = 'old henry bars' and not exists (select 1 from recipes where lower(title) = 'oh henry bars');

insert into recipes (title, category, sort, section)
select v.title, v.category, v.sort, 'handed_down' from (values
  ('Chex mix', 'Snack', 0),
  ('Chicken noodle soup', 'Dinner', 1),
  ('Chocolate chip cookies', 'Dessert', 2),
  ('Peanut brittle', 'Dessert', 3),
  ('Scotcheroos', 'Dessert', 4),
  ('Butterscotch Rice Krispies', 'Dessert', 5),
  ('Stovetop popcorn', 'Snack', 6),
  ('Cheesy potatoes', 'Side', 7),
  ('Ham balls', 'Dinner', 8),
  ('Ham salad', 'Snack', 9),
  ('Oyster soup', 'Dinner', 10),
  ('Chili', 'Dinner', 11),
  ('Ham and cheese poppy seed sliders', 'Snack', 12),
  ('Chocolate pudding', 'Dessert', 13),
  ('Oh Henry bars', 'Dessert', 14),
  ('Spicy scalloped potatoes', 'Side', 15),
  ('Mexican wontons', 'Snack', 16),
  ('Bacon-wrapped water chestnuts', 'Snack', 17),
  ('Cheese ball', 'Snack', 18),
  ('Homemade pizza', 'Dinner', 19),
  ('Popovers', 'Side', 20),
  ('Breakfast quiche', 'Breakfast', 21),
  ('Breakfast hash brown muffins', 'Breakfast', 22),
  ('Applesauce', 'Side', 23),
  ('Stromboli', 'Dinner', 24),
  ('Taco dip', 'Snack', 25)
) as v(title, category, sort)
where not exists (select 1 from recipes r where lower(r.title) = lower(v.title));
