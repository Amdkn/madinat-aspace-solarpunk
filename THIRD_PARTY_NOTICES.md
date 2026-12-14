# Third-party notices

## Agent Office — MIT License

Les modèles suivants de `public/models/` sont des copies à l'identique (même empreinte SHA-1) de fichiers
d'[Agent Office](https://github.com/AgentSystemLabs/agent-office) (`src/client/models/`), générés là-bas par les
scripts Blender de `blender/scripts/` :

| Fichier | SHA-1 (12 premiers) |
| --- | --- |
| `desk_props.glb` | `4394146f47f6` |
| `dog-shiba.glb` | `875308bf3b8a` |
| `kitchen.glb` | `720f38b4eb0f` |
| `lounge.glb` | `5caa33040834` |
| `plants.glb` | `56c1021e62da` |

```
MIT License

Copyright (c) 2026 AgentSystemLabs

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

Les autres modèles (`bayt_dome`, `gate_and_bridge`, `solar_ring_arc`, `vehicles_and_flora`, `villa_and_souk`) sont
propres à ce dépôt (`blender/build_city_kit.py`).

## DejaVu Sans Bold (font)

`public/fonts/DejaVuSans-Bold.ttf` is DejaVu Sans Bold (https://dejavu-fonts.github.io), derived from Bitstream Vera.
Bitstream Vera fonts copyright (c) 2003 Bitstream, Inc.; DejaVu changes are in the public domain. Licensed under
the Bitstream Vera Fonts licence (https://dejavu-fonts.github.io/License.html), which permits redistribution with the
font software. It is self-hosted so the 3D city's text never loads fonts from a CDN.

## Cubefarm — screens and panels (MIT)

`src/world/screens/cubefarmScreens.ts`, `src/world/screens/useLiveScreens.ts` and the floor console in
`src/ui/DepartmentCommandDeck.tsx` port the terminal painter, whiteboard columns, screen-repaint rules and panel
layout of Cubefarm (https://github.com/leonvanzyl/cubefarm @157efde, `client/src/world/draw.ts`,
`client/src/world/Desk.tsx`, `client/src/ui/TerminalView.tsx`, `client/src/ui/KanbanView.tsx`).

MIT License — Copyright (c) 2026 Leon van Zyl. Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the "Software"), to deal in the Software without
restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense,
and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the
following conditions: The above copyright notice and this permission notice shall be included in all copies or
substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND.
