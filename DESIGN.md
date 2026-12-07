# Assembly Studio workspace contract

The supplied brief is the visual authority. This is a working desktop IDE, with a compact title bar, activity rail, resizable Explorer, Monaco editor, bottom console and CPU inspector. It is not a landing page.

- Dark: background/editor #000002; foreground #FEFEFE; restrained neon #01B36C. Light: background #ECE6DC; foreground #050505; neon #E65BC4 with darker pink for readable text.
- One interaction accent per theme; BIN/OCT/DEC/HEX retain category colors only in data. Errors remain explicitly labeled.
- Paired light theme uses the palette supplied in the brief.
- Lora Variable with Vietnamese coverage for UI; JetBrains Mono for editor, terminal and machine state. Fonts and Monaco load locally.
- Flat surfaces, 1px dividers, restrained 4–8px radii; shadows only on menus/dialogs.
- Desktop data density takes priority. Small screens collapse side panels and retain editor/debug controls; dedicated tools scroll internally.
- CPU data comes exclusively from the backend Session instance. No demo register values or fabricated execution output.
- Architecture diagram is explicitly conceptual; unknown flags and indirect targets remain unknown.
- UI tokens: frontend/src/styles.css. Editor token colors: frontend/src/editor/AssemblyEditor.tsx.

Skills applied: ui-ux (direct-build branch), ui-ux-pro-max (React performance/accessibility), ui-styling (Tailwind semantic tokens). huashu-design explicitly excludes production systems requiring backends, so its prototype approval workflow does not govern this application.

Execution: CPU controls operate on real emulator snapshots; total instruction count is unknown for arbitrary loops. Numeric traces are pure calculations, with separate playback and 0.5/1/2/4× speeds. Pause when hiding the page. Number tools and their engines load lazily.
