# [Abyssal](https://github.com/eyszu/abyssal) web framework as frontend

### Installation

```bash
npm install
npm run dev
```

Run `npm run dev` to develop, and `npm run build` to output the production site to `dist/`.

A few things specific to your framework:

- **Register components before `mount()`.** The same goes for `router([...])` if you use `<router-view>`.
- **CSP:** Abyssal uses `new Function`, so a server with a strict Content Security Policy would need `'unsafe-eval'`.
- **Debugging:** add `?abyssal-debug` to the dev URL to log signal writes and highlight DOM updates.

If you're serving the API with Mortred, add the same `/api` proxy in `vite.config.js` as before. `/api/` links are already excluded from Abyssal's router by default.