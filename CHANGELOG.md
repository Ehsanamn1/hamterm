# Changelog

## 0.2.0 — 2026-12-26

### Improved
- Local date handling no longer derives calendar dates from UTC timestamps.
- Imported and persisted data is normalized, length-limited, and constrained to known enums and safe colors/dates/IDs.
- Backup files now carry a format and schema version; legacy raw JSON exports remain importable.
- Import asks before replacing current data and rolls back in-memory state when persistence fails.
- Storage and browser notification errors are handled without breaking the UI.
- Modals support Escape, focus restoration, and keyboard focus containment.
- Browser back/forward navigation now synchronizes the visible section.
- Course-to-task navigation resets stale task filters.
- Mobile notification control and menu accessibility have been improved.
- Service worker uses a new cache namespace, network-first page navigation, and app-scoped cache cleanup.

### Maintenance
- Source files are published from the repository root instead of Base64 archive fragments.
- GitHub Actions runs syntax and static validation before deployment.
