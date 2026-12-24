# Change Log

All notable changes to this project will be documented in this file.

## [1.0.0] - 08-04-2025

### Added

- Initial release
- Support for **8 different comment symbols** with colour highlighting ( `!`, `@`, `#`, `$`, `&`, `*`, `?` and `TODO:`)
- Line comment support
- Dynamic font weight matching VS Code editor settings
- Enable / disable commands
- Real-time highlighting updates while typing

## [1.0.1] - 2025

### Changed

- Slightly tweaked and improved colour palette for better readability

## [1.1.0] - 20-09-2025

### Added

- Extension is now **activated by default**

## [2.0.0] - 13-01-2026

### Added

- Expanded symbol support (now **12 total**):
  - `?` Question / uncertainty
  - `*` Important note
  - `!` Warning / alert
  - `@` Mention / reference
  - `TODO:` Task / reminder (bold + coloured)
  - `$` Cost / money related
  - `&` Connection / related info
  - `#` Tag / category
  - `%` Performance / metrics
  - `~` Approximate / soft note
  - `` ` `` Code / technical detail
  - `^` Improvement / optimization
- Proper block comment support `/* */`
- Language-aware styling across supported languages
- `.txt` file support using comment prefix `#;`
- More Colour palette changes

### Changed

- Better method of finding comments
- Improved block and line comment handling consistency
- More accurate symbol detection at comment start only

## [2.5.0] - 04-03-2026

### Fixed

- Fixed conflict with **Doxygen** & **JSDoc**
- Highlighting now, only happens **after** the comment symbol, instead of whole line

### Changed

- Expanded language list
- Highlighting fully **avoids** Doxygen & JSDoc

### New issues

- `TODO:` no longer  gets highlighted in regular block comments

## [2.6.0] - 05-03-2026

### Fixed

- Fixed newly discovered Issue with symbol recognition in line comments
- Extension should now behave as expected

### Changed

- Expanded language list to also support: `java`,`groovy`,`go`

### Existing issues

- `TODO:` still don't get highlighted in regular block comments
  - *Temporary fix* : add `//` before `TODO:` in block comments

## [2.7.0] - 31-03-2026

### Added

- Support for **Markdown Delimiters** (`` ` ``, `*`, `**`).
  - `` ` `` delimiter highlights a single word Green
  - `` * `` delimiter highlights a single word Purple and *italic*
  - `` ** `` delimiter highlights a single word Gold and **Bold**

### Fixed issues

- `TODO:`s now, get highlighted in regular block comments

### New issues

- `*` specifically requires that you write like: `// *`, and not like this: `//*`
  - *Temporary fix* : add a space between `//` and `*` symbol.

## [2.8.0] - 31-03-2026

### Changed

- Expanded language list to also support: `php`
- Partially restructured code.

### Existing issues

- `*` specifically requires that you write like: `// *`, and not like this: `//*`
  - *Temporary fix* : add a space between `//` and `*` symbol.

## [2.9.0] - 24-12-2026

### Added

- Block comment support for Lua (`--[[ ]]`), PowerShell (`<# #>`), Odin and JSON with Comments (`/* */`)
- Multiline strings are recognised (e.g. Python docstrings, JavaScript template literals), so their contents are not treated as comments

### Changed

- Rewrote comment detection to track strings and block comments
- All visible editors are now highlighted, not only the active one
- Doxygen & JSDoc tags such as `@param` are no longer coloured in line comments
- Highlights now follow changes to the editor font weight without a reload

### Fixed

- `//*` now works the same as `// *`
- Comment symbols inside strings (such as URLs) are no longer highlighted
- `/*` inside a string or line comment no longer starts a block comment
- One-line block comments no longer colour the code around them
- URLs inside block comments no longer break highlighting
- `*italic*` now works correctly in `*` comments
- Overlapping Markdown delimiters no longer produce wrong colours
- Cobalt `///` and `///%` comment prefixes are now recognised
- Old colours are cleared after disabling the extension or changing a file's language
- Decorations and timers are now cleaned up when the extension is deactivated

### Existing issues

- Nested template literals and shell heredocs can confuse comment detection
