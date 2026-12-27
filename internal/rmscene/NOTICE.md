# rmscene — vendored .rm v6 parser

Source: https://github.com/joagonca/rmc-go (package `parser`), commit `bd02d37ca91a5d70981ad18571a41e98d7541b2e`.
License: MIT (as stated in the upstream README), itself a port of https://github.com/ricklupton/rmscene (MIT).

Local changes:
- package renamed `parser` → `rmscene`
- two `fmt.Printf` debug/warning lines in `scene_stream.go` routed to `logrus.Debugf`
- text items: inline formatting codes (bold/italic), as in rmscene `read_string_with_format`
- glyph ranges (text highlights on pdf/epub pages), as in rmscene `glyph_range_from_stream`
- `HasTag`, styles `Checkbox2*`/`Numbered2`, and `CrdtSequence.Ordered` (port of rmscene `toposort_items`)
- paragraph formats: the subblock is read by its length, so bytes after the style are skipped (`readTextFormat`)
- lengths read from the file are capped (`MaxAlloc`, and the bytes left in the block) before allocating
