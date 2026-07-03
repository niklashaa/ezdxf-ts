// hpgl2 add-on (HPGL/2 plot-file parser / interpreter / virtual plotter)
export * as hpgl2 from "./hpgl2/index.js";
// text2path add-on (text -> Path/Hatch/virtual-entity conversions)
export * as text2path from "./text2path.js";
// xplayer add-on (cross-backend player: replays hpgl2 recordings on drawing backends)
export * as xplayer from "./xplayer.js";
// acadctb add-on (read/write AutoCAD CTB/STB plot-style tables)
export * as acadctb from "./acadctb.js";
// tablepainter add-on (render tables built from DXF primitives)
export * as tablepainter from "./tablepainter.js";
// r12writer add-on (fast standalone DXF R12 writer)
export * as r12writer from "./r12writer.js";
// importer add-on (import entities/tables/blocks between documents)
export * as importer from "./importer.js";
// iterdxf add-on (iterative reading of huge DXF files)
export * as iterdxf from "./iterdxf.js";
// mtextsurrogate add-on (MTEXT surrogate built from TEXT entities for R12)
export * as mtextsurrogate from "./mtextsurrogate.js";
// mixins add-on (SubscriptAttributes mixin)
export * as mixins from "./mixins.js";
// gerber add-on (ASTM-D6673-10 DXF R12 export for Gerber Technology tools)
export * as gerber from "./gerber.js";
// r12export add-on (export any document as DXF R12)
export * as r12export from "./r12export.js";
// mtxpl add-on (explode MTEXT into TEXT/LINE/SOLID primitives)
export * as mtxpl from "./mtxpl.js";
// dimlines add-on (legacy dimension-line renderer built from DXF primitives)
export * as dimlines from "./dimlines.js";
// geo add-on (GeoJSON __geo_interface__ proxy + WGS84<->World-Mercator transforms)
export * as geo from "./geo.js";
// meshex add-on (STL/OBJ/OFF/PLY/OpenSCAD/IFC mesh exchange)
export * as meshex from "./meshex.js";
// pycsg add-on (constructive solid geometry: BSP-tree boolean ops over meshes)
export * as pycsg from "./pycsg.js";
// binpacking add-on (2D/3D bin packing + genetic-algorithm-driven subset packing)
export * as binpacking from "./binpacking.js";
// genetic_algorithm add-on (generic GA driver: DNA, mutation/crossover/selection)
export * as genetic_algorithm from "./geneticAlgorithm.js";
// menger_sponge add-on (Menger-sponge / Jerusalem-cube fractal mesh generator)
export * as menger_sponge from "./menger_sponge.js";
// sierpinski_pyramid add-on (Sierpinsky-pyramid fractal mesh generator)
export * as sierpinski_pyramid from "./sierpinski_pyramid.js";
// openscad add-on (OpenSCAD script builder; run() throws — external binary unsupported)
export * as openscad from "./openscad.js";
// drawing add-on (decompose DXF entities into primitives, render via SVG/DXF/JSON backends)
export * as drawing from "./drawing/index.js";
// dxf2code add-on (translate entities into TS/JS source that recreates them)
export * as dxf2code from "./dxf2code.js";
