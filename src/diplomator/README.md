# Diplomator

Web app to generate the diplomas of the OCI national final: medals (gold, silver, bronze),
honorable mentions, participation and any other kind of diploma, and the slides that announce
the winners at the ceremony. It runs entirely client side: the data never leaves the page, except
the winners sent to Google Slides when adding the slides to a presentation.

## Usage

1. **Load participants**: drop a CSV, Excel or LibreOffice file, browse for one, or paste rows
   anywhere on the page with Ctrl+V (e.g. a range copied from Google Sheets). The rows must be in
   ranking order.
2. **Match columns**: drag the columns with the first names and the last names onto their
   fields (one column with the full name also works). Other columns are ignored. Names are
   normalized to "Nombre Apellido de la Fuente".
3. **Templates**: by default the first person gets the gold template, the next 3 silver, the
   next 6 bronze and everyone else participation. The counts can be changed, and so can the
   template or the name of anyone (ties, honorable mentions, templates added later). Unchecking
   someone leaves them out: no diploma, no slide, and their medal goes to the next one.
4. **Diploma**: the event, place and date, written once for every diploma, and a preview of the
   diploma of anyone.
5. **Download**: one PDF with every diploma to print (ordered by template, then ranking), or a
   `.zip` with one PDF per person (`01 Oro - Nombre.pdf`, …), e.g. to send them with Mail Merge.
6. **Winner slides**: slides to project the winners at the ceremony, added at the end of a Google
   Slides presentation (sign in with Google and choose it with the Picker). See below.

### Winner slides

The slides go from the lowest award to the highest (templates added in the app, participation,
honorable mention, bronze, silver, gold), and within each one from the lowest ranking to the best,
so the best one is announced last. Each category can be
left out and has its own title ("🥇 Medalla de Oro", …) and most people per slide (by default 4
participation, 3 honorable mentions, 3 bronze, 1 silver, 1 gold). A category that doesn't divide
evenly is split into even slides: 7 bronze medals by 3 are 3, 2, 2.

Each category opens with a separator slide: its text in capitals on a light gray page, with its
emojis on a line below ("Medallas de Plata 🥈"). Leaving the text empty leaves the separator out.

Under each name, the slides can show other columns of the spreadsheet (e.g. the school), chosen
by their header.

The layout is fixed and the preview shows it: the title in capitals (in Oswald) on a light gray
band across the top, and the names centered below it. The slides use the blank
layout of the presentation's theme (of the master of its last slide), so they get its background,
the font of the names and the text colors.

Every slide Diplomator creates has an id starting with `diplomator_`. Adding the slides again
first deletes those, so fixing a name and generating again leaves no duplicates; slides made by
hand (even duplicated from a generated one) are not touched. Everything is sent in one batch: if
something fails, the presentation is left as it was.

### Templates

"Edit templates" opens a visual editor ([pdfme](https://pdfme.com) Designer) at
`/diplomator/templates/`:

- **Common layer**: logos and signatures, drawn under every template. "Add logo" inserts a logo
  in the top row and "Add signer" a signer (signature image, line, name and role) at the bottom;
  each lays out its row again (one centered, several spread across the width).
- **Templates**: the texts of each kind of diploma. Gold, silver, bronze, honorable mention and
  participation always exist; others can be added (empty or as a copy), renamed and deleted.

Texts can use `{name}`, `{event}`, `{place}` and `{eventDate}`, and `**bold**` when their format
is inline markdown. Every box is printed as it is shown in the editor.

While dragging or resizing, boxes snap to the page center and edges, to the edges and centers of
the other boxes, and to guides dragged out of the rulers. A selection of several boxes snaps as a
whole, so it can be centered on the page. This comes from a patch to pdfme (see
[the repository README](../../README.md#development)).

Under Align, the editor has a **Distribute** row: equal gaps between the selected boxes in the
order they sit on the page (3 or more; the outer ones stay put), or equal gaps across the whole
page, edges included, like PowerPoint's "Align to Slide" (1 or more).

Templates are saved in the browser (localStorage) and can be exported and imported as a JSON
file. The defaults live in [`templates/`](templates): when one of them changes, a template not
edited in the browser follows it, and one that was edited is kept, with a notice to use the new
version or keep the edited one.

"Reset to default" (in the toolbar) puts back the default of the template or common layer being
edited; it keeps the template's name. "Reset all to defaults" (in the sidebar) resets everything,
names included. Templates added in the app have no default, so they don't have the first button.

## Development

See the [repository README](../../README.md) for how to run, test and build the site.

- `lib/templates.ts`: the template model (common layer as pdfme's `staticSchema`) and the defaults.
- `lib/layout.ts`: the "Add logo" and "Add signer" helpers.
- `lib/arrange.ts` and `lib/designerPlugins.ts`: the Align/Distribute buttons. pdfme draws plugin
  fields after its own, but one named `align` replaces its Align row in place.
- `lib/pdfme.ts`: fonts, plugins and PDF generation (`@pdfme/generator`; the print PDF
  joins one PDF per template with pdf-lib).
- `TemplatesPage.tsx`: the editor page. The Designer (pdfme + antd) is loaded only there.
- `lib/slides.ts`: which winners go on which slide, and where on the slide.
  `google/slides.ts` turns that into Google Slides API requests (the only Google access of the
  app; see [docs/google-access.md](../../docs/google-access.md)).

Fonts: Roboto and Merriweather Bold (SIL OFL, see `public/diplomator/fonts/OFL.txt`). To change a
default template, edit it in the app, export the templates and copy its `schemas` into the JSON
file in `templates/`.
