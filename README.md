# Gilman Kitchen Catalog

A phone web app for Mom: family recipes to cook, check off, photograph and keep. Two sections: Handed Down (Mom's recipes) and New Favorites. Every dish cooked earns a gold spoon.

- Hosting: GitHub Pages (free). Recipes, cook logs and photos: Supabase (free plan), private to the people Jacob adds.
- With the two Supabase values in `config.js` left empty, the app runs in preview mode with Jacob's list of favorites saved on that phone only.

## One-time setup (Jacob)
1. Supabase: make a new project for this app (free plan allows two).
2. In SQL Editor, open a new, empty query, paste all of `setup.sql`, press Run, and look for "Success".
3. Authentication > Sign In / Providers: turn off "Allow new users to sign up". (Anyone signed in can see every recipe, so sign-ups must stay closed.)
4. Authentication > URL Configuration: set Site URL to the app's GitHub Pages address, and add the same address under Redirect URLs.
5. Authentication > Users > Add user > Create new user: add Mom's email with a password, and tick auto confirm. Supabase's built-in email only reaches the project's own team, so invite emails may never arrive for Mom. Do the same for yourself. (The app's "email me a sign-in link" button is hidden for the same reason.)
6. In SQL Editor, open a new, empty query, paste all of `recipes.sql`, press Run, and look for "Success". This adds your list of favorites.
7. Project Settings > API: copy the Project URL and the publishable (anon) key into `config.js` on GitHub.
8. On setup day, sign her in once on her phone. The app remembers her after that.
