# Assembly Studio workspace contract

The supplied brief is the visual authority. This is a working desktop IDE, with a compact title bar, activity rail, resizable Explorer, Monaco editor, bottom console and CPU inspector. It is not a landing page.

- Dark default: background #111827; editor #0F172A; sidebar #182132; surface #1E293B.
- Semantic accents: primary #818CF8; registers/memory reads #38BDF8; changes #34D399; writes/current instruction #FBBF24; errors #F87171.
- Paired light theme uses the palette supplied in the brief.
- Inter for chrome; JetBrains Mono for editor, terminal and machine state. Fonts and Monaco load locally.
- Flat surfaces, 1px dividers, restrained 4–8px radii; shadows only on menus/dialogs.
- Desktop data density takes priority. Small screens collapse side panels and retain editor/debug controls; dedicated tools scroll internally.
- CPU data comes exclusively from the backend Session instance. No demo register values or fabricated execution output.
- Architecture diagram is explicitly conceptual; unknown flags and indirect targets remain unknown.
- UI tokens: frontend/src/styles.css. Editor token colors: frontend/src/editor/AssemblyEditor.tsx.

Skills applied: ui-ux (direct-build branch), ui-ux-pro-max (React performance/accessibility), ui-styling (Tailwind semantic tokens). huashu-design explicitly excludes production systems requiring backends, so its prototype approval workflow does not govern this application.
