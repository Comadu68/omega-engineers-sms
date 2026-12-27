# Third-Party Notices and Attribution

The business logic, database schema, IPC authorization guards, encrypted `.obak` backup container, audit hash chain, and application screens for Omega Engineers Service Station were written for the EER4189 Software Design in Group project.

This application uses the following open-source libraries and component patterns. Each remains licensed under its respective upstream terms.

## UI Primitives Adapted into Source

Component wrappers under `src/renderer/components/ui/` and the `cn()` class-name helper in `src/renderer/lib/utils.js` follow the MIT-licensed shadcn/ui component patterns (https://ui.shadcn.com), adapted to plain JavaScript (`.jsx`) and the Omega Engineers color tokens.

## Runtime and Build Dependencies

| Package | License | Role in this project |
| :--- | :--- | :--- |
| `electron` | MIT | Desktop application runtime and native printing |
| `electron-builder` | MIT | Windows NSIS installer packaging |
| `react`, `react-dom` | MIT | Renderer UI framework |
| `vite`, `@vitejs/plugin-react` | MIT | Renderer bundler and dev server |
| `better-sqlite3-multiple-ciphers` | MIT | Encrypted local SQLite driver |
| SQLite | Public Domain | Embedded relational database engine |
| `radix-ui` | MIT | Accessible headless dialog, select, popover, tabs, and tooltip primitives |
| `tailwindcss`, `@tailwindcss/vite`, `tw-animate-css` | MIT | Utility CSS framework and transition utilities |
| `lucide-react` | ISC | Icon library |
| `sonner` | MIT | Toast notifications |
| `class-variance-authority` | Apache-2.0 | Variant class builder for UI primitives |
| `clsx` | MIT | Conditional class joining |
| `tailwind-merge` | MIT | Tailwind class conflict resolution |
| `concurrently`, `cross-env`, `wait-on` | MIT | Development script orchestration |

Full license texts for installed packages are located in their respective directories under `node_modules/`.
