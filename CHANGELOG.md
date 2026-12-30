# Changelog

All notable changes to Veil are recorded in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- IPv6 addresses, including the compressed `::` form, are now covered by the **IP addresses** type.
- A **Crypto wallet addresses** type for Bitcoin addresses (checked with their checksum) and Ethereum addresses.
- A **UUIDs** type.
- Open shadow DOM support. The picker, saved rules and sensitive data hiding now work inside web components with an open shadow root, including nested ones and components that load later. Closed shadow roots stay out of reach.
- A **Fake** style for sensitive data. It replaces each match with a made-up value of the same shape, such as another amount in the same currency, so demo recordings and screenshots look real. The same value always gets the same placeholder, and the shortcut still shows the original data.

### Fixed

- In a small iframe, the options under **Blur** and **Hide** in the panel now scroll into view when you open them.

## [1.2.0] - 2026-12-30

### Added

- Sensitive data settings for all sites. Choose **All sites** in the popup to hide the same data everywhere. A site can still turn hiding off or use its own values.
- A warning when a rule finds no element on the page: the toolbar icon shows a red **!**, and the popup marks the rule and offers **Pick again** to move it to another element.
- **All N elements like this** in the panel. One rule now hides, blurs or rewrites the same element in every table row, card or list item, including items that load later.
- A **Similar pages** scope for rules. It applies a change on every page whose path matches a pattern, such as `/customers/*`. Veil suggests the pattern from the current address, and you can edit it.

## [1.1.0] - 2026-10-04

### Added

- The element picker now works inside iframes, including iframes from other sites. Hide, blur and text rules made inside an iframe apply only in that iframe, and the popup lists them with the rules for the page around it.

### Changed

- Sensitive data hiding now also covers iframes, with the settings of the page around them.

## [1.0.4] - 2026-09-20

### Changed

- The Blur style for sensitive data no longer shows the data on hover by default. Turn on **Show hidden data clearly while I hover over it** in the popup to get that behavior back.

## [1.0.3] - 2026-09-19

### Removed

- The `activeTab` permission. The host permissions already give Veil access to every http and https page, so `activeTab` added nothing.

## [1.0.2] - 2026-09-17

### Changed

- The release zip now holds only the extension files. It no longer includes the repository documentation, such as `README.md` and `CHANGELOG.md`.

## [1.0.1] - 2026-09-17

### Changed

- New deep teal brand color (`#0F766E`) for the icon, popup, on-page panel and picker.
- Shorter extension description, because the Chrome Web Store allows at most 132 characters.

### Fixed

- API keys and tokens inside code elements are now hidden.
- After an install, update or reload, Veil now really starts again in open tabs. The 1.0.0 release did not have the host permissions that this needs.

## [1.0.0] - 2026-09-17

### Added

- Element picker: select any element, then hide it, blur it, or replace its text, on one page or on the whole site.
- Sensitive data hiding per site, with Mask, Blur and Hide styles.
- Detectors for money, emails, phone numbers, card numbers, IBANs, API keys and tokens, and IP addresses.
- Custom words and `/patterns/` for sensitive data hiding.
- Money detection for Indian lakh grouping, such as `Rs. 1,00,000`.
- Shortcuts: Alt+Shift+V starts the picker, Alt+Shift+X pauses Veil, and Alt+Shift+M shows the hidden data on the current tab.
- Export and import of rules as JSON.
- Automatic restart in open tabs after Veil is installed, updated or reloaded.

### Fixed

- Pausing Veil now also stops sensitive data hiding.
- After a Veil reload, popup controls now keep working in tabs that were already open.

[Unreleased]: https://github.com/jnahian/veil-chrome-ext/compare/v1.2.0...HEAD
[1.2.0]: https://github.com/jnahian/veil-chrome-ext/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/jnahian/veil-chrome-ext/compare/v1.0.4...v1.1.0
[1.0.4]: https://github.com/jnahian/veil-chrome-ext/compare/v1.0.3...v1.0.4
[1.0.3]: https://github.com/jnahian/veil-chrome-ext/compare/v1.0.2...v1.0.3
[1.0.2]: https://github.com/jnahian/veil-chrome-ext/compare/v1.0.1...v1.0.2
[1.0.1]: https://github.com/jnahian/veil-chrome-ext/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/jnahian/veil-chrome-ext/releases/tag/v1.0.0
