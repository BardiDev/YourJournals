# Adding a feature (example: a "Books" list)

**Backend**
1. `daybook/schema.py` → add `CREATE TABLE IF NOT EXISTS books (...)` (and an index if needed).
2. `daybook/routes/books.py`:
   ```python
   from ..http.router import route
   @route('POST', '/api/books')
   def save(req):            # req.json, req.con (already in a transaction)
       ...
       return {'ok': True}
   ```
   and add `books` to the import list in `daybook/routes/__init__.py`.
3. Include the rows in `services/snapshot.py → build()` (and `services/backup.py` if they must be restored).

**Frontend**
4. `web/js/features/books/page.js` → `export function renderBooks(){ return `...` }`
5. `web/js/features/books/actions.js`:
   ```js
   import { onClick, onSubmit } from '../../core/actions.js';
   onClick({ 'add-book': async () => { ... await reloadRender(); } });
   ```
6. In `web/js/main.js`: `import './features/books/actions.js'` and `registerPage('books', renderBooks)`.
7. Add `'books'` to `PAGE_IDS` (core/state.js) and an icon in `core/render.js → PAGE_ICONS`.
8. Add `nav.books` (and any other keys) to `locales/fa.js` **and** `locales/en.js`; run `python tests/check_i18n.py`.
9. Add a test to `tests/test_api.py` (and `test_ui.py` if there is UI).

Tip: copy `features/goals/` — it is the smallest complete example (page + actions + modals + list ordering).
