# Texture Check for Blender

See which external image paths in a Blender file share a filename. Optionally compare an actual texture folder and see which file Blender might pick. Open `index.html` locally or [try the hosted check](https://texturesets.beacon.host/check.html). Choose **Try the sample** for a report without supplying a file.

Two materials can both refer to `Color.png`. When the original folders move, a filename search can find valid files while mixing up the materials. This reader shows the folders Blender recorded. It works best on a backup saved before relinking.

## Using the report

1. Open a file you trust in Texture Check. It runs in a browser worker. No Blender install, upload or account is required.
2. Start with **Flagged only**. Switch on **Full paths** if shortened paths look alike. Two records pointing at one saved path count as one path.
3. Choose a texture folder if it is available. The list compares file names and byte sizes locally. Use **Folder results** to isolate competing files, names with no matches or rows that need review.
4. Compare the original folders against the material names. For a manual fix, use the Image Editor in Blender to replace the relevant image and save a new copy.
5. Save a filtered text list if needed. Review folder names before sharing. Clear the report to drop the results from the page.

This is a read-only metadata check. It sees only the files you select. It cannot verify current image paths or change the project. Choosing a folder shares file names, subfolders and sizes with the page. The comparison never reads image contents. It does not execute embedded Python. Matching is case-insensitive after Unicode normalization, so two path spellings can refer to one file. Linked library contents, images stored inside the file, generated sources, video, sequences and tiled images are outside the check.

## Compatibility

Use a 64-bit little-endian .blend saved by Blender 4.5 or 5.0–5.3. Tested with files saved by 4.5.17, 5.2.5 and 5.3.1 on macOS and read in Chromium. Limits are 192 MiB unpacked and 96 MiB compressed, 9,000 local image records and Zstandard frames with declared sizes up to 16 MiB. If an unusual compressed layout fails, try saving an uncompressed copy in Blender.

## How to read the folder comparison

The folder picker is optional. Choose just a texture directory with up to 45,000 files. An empty file is ignored. The predicted pick depends on what the browser can see. Check the original material before you save.

Blender compares matching filenames and can prefer the largest file in bytes. In a controlled test, changing only PNG compression reversed the choice between a 64 × 64 texture and a 512 × 512 texture. The RGB values of both files stayed the same. We checked Blender [4.5.17](https://github.com/blender/blender/blob/v4.5.17/source/blender/blenkernel/intern/bpath.cc#L329-L339), [5.2.5](https://github.com/blender/blender/blob/v5.2.5/source/blender/blenkernel/intern/bpath.cc#L409-L419) and [5.3.1](https://github.com/blender/blender/blob/v5.3.1/source/blender/blenkernel/intern/bpath.cc#L409-L419) on macOS. By default, the search skips references whose original paths still exist.

The comparison makes no prediction for equal largest sizes or different spellings. Search depth, permissions and platform differences can affect the real result. The sample uses the names and sizes of the six practice textures.

## Reproduce the portable page

The ready-to-open page includes all code and styles. To rebuild with Python 3.9 or later and run the optional Node.js tests, use

```sh
python3 build.py
node tests/reader.cjs
```

For an integration test, extract the free [Two Mugs practice scene](https://texturesets.beacon.host/Two-Mugs.zip) into a temporary directory. Pass the untouched .blend path as a single argument.

```sh
node tests/reader.cjs "/path/to/Two Mugs/Two Mugs.blend"
```

The reader walks Blender file blocks, finds the SDNA field layout and reads local Image records. See [Blender’s header definition](https://github.com/blender/blender/blob/main/source/blender/blenloader_core/BLO_core_blend_header.hh) and [file format release notes](https://developer.blender.org/docs/release_notes/5.0/core/).

## Credits

An independent KDHorizon Tools project made with AI assistance. The code in this repository is MIT licensed. Zstandard decoding uses [fzstd 0.1.1](https://www.npmjs.com/package/fzstd/v/0.1.1) by Arjun Barrett, with its [MIT notice](src/fzstd-LICENSE.txt). The practice scene is available separately under CC0.

KDHorizon Tools also makes Texture Set Repair, a paid Blender extension. This standalone checker works on its own. No extension files are included.

