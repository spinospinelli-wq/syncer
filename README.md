# Syncer

Syncer is a command-line utility that compares two folders containing JPEG images and identifies JPG files that exist in the source but not in the target. It uses SHA-256 hashes of file contents, so identical images are detected regardless of their filenames or directory paths.

The program does not copy files or delete anything directly. It prints copy commands or writes them to an executable Bash script, which is then run only by the user.

## Purpose

- Scan one or more source directories recursively for `.jpg` and `.jpeg` files.
- Scan a target directory recursively for existing images.
- Compare images by SHA-256 content hash.
- Generate `mkdir` and `cp -v` commands for missing images.
- Avoid overwriting an existing target filename by adding `_1`, `_2`, and subsequent suffixes.
- Optionally organize copied files using EXIF dates.

## Usage

Build and run the program:

```bash
npm install
npm run build
npm start
```

The default source and target directories are:

- Source: `/run/media/spinelli/9506367e-e9ef-4125-af5b-e95889d7aee6/home/spinelli/condiviso/Immagini`
- Target: `/discone/condiviso/Immagini`

Run it explicitly:

```bash
node dist/find-jpg-copy-commands.js --source SOURCE_DIR --target TARGET_DIR --output copy-missing.sh
```

Then review the generated script before running it:

```bash
bash copy-missing.sh
```

## Options

| Option | Short form | Description |
| --- | --- | --- |
| `--source SOURCE_DIR` | `-s SOURCE_DIR` | Adds a source directory to scan. Repeat the option to scan multiple sources. |
| `--target TARGET_DIR` | `-t TARGET_DIR` | Sets the target directory. |
| `--output OUTPUT_SH` | `-o OUTPUT_SH` | Writes generated copy commands to an executable Bash script. |
| `--use-exif-dirs` | `--exif-dirs` | Stores files in `YEAR/MM/YYYY-MM-DD/` directories based on EXIF capture date. Files without a usable EXIF date retain their source-relative path unless `--alt-exif-dir` is set. |
| `--alt-exif-dir ALT_DIR` | None | Sets the destination directory where the generated target script copies all non-classifiable images—those with missing or unusable EXIF data. This option also enables EXIF-based directory handling. |
| `--help` | `-h` | Shows command usage and exits. |

Positional arguments are also accepted:

```bash
node dist/find-jpg-copy-commands.js [SOURCE_DIR [TARGET_DIR [EXTRA_SOURCE_DIR...]]]
```

For example:

```bash
node dist/find-jpg-copy-commands.js -s /mnt/photos-a -s /mnt/photos-b -t /data/photos -o missing.sh --use-exif-dirs
```

To place images with missing or unusable EXIF dates directly in a separate folder instead of the normal target directory:

```bash
node dist/find-jpg-copy-commands.js --source /mnt/photos --target /data/photos --alt-exif-dir /data/photos/no-exif --output missing.sh
```

## Behavior

- Both source and target are scanned recursively.
- JPG and JPEG filenames are matched case-insensitively.
- Duplicate source files with the same hash are compared as one image; only the first source file is used for a copy command.
- The target is not modified by this program.
- Progress, elapsed time, ETA, file counts, and identical/missing totals are reported while scanning.

## Tests

After building, run:

```bash
npm run build
node --test test/exif-path.test.js
```

## Project scripts

- `npm run build` — compile TypeScript into `dist/`.
- `npm start` — run the compiled program.

# EXAMPLES


```
./generate_missing_jpg_copy.sh \
    --source /run/media/spinelli/9506367e-e9ef-4125-af5b-e95889d7aee6/home/spinelli/Immagini/belle  \
    --source /run/media/spinelli/9506367e-e9ef-4125-af5b-e95889d7aee6/home/spinelli/Immagini/foto_nonno  \
    --source /run/media/spinelli/9506367e-e9ef-4125-af5b-e95889d7aee6/home/spinelli/Immagini/foto_nonno_ritagliate  \
    --source /run/media/spinelli/9506367e-e9ef-4125-af5b-e95889d7aee6/home/spinelli/Immagini/u  \
    --source /run/media/spinelli/9506367e-e9ef-4125-af5b-e95889d7aee6/home/spinelli/Immagini/v  \
    --exif-dirs


./generate_missing_jpg_copy.sh \
    --source /run/media/spinelli/9506367e-e9ef-4125-af5b-e95889d7aee6/home/spinelli/park  \
    --exif-dirs

./generate_missing_jpg_copy.sh \
    --source /run/media/spinelli/9506367e-e9ef-4125-af5b-e95889d7aee6/home/spinelli/park  \
    --exif-dirs

./generate_missing_jpg_copy.sh \
    --source /run/media/spinelli/42e391aa-a8ae-40c6-8000-656868c24089/home/spinelli/condiviso/Immagini  \
    --exif-dirs

./generate_missing_jpg_copy.sh \
    --source /run/media/spinelli/42e391aa-a8ae-40c6-8000-656868c24089/home/spinelli/park  \
    --exif-dirs


./generate_missing_jpg_copy.sh \
    --source /run/media/spinelli/a6dd1323-e203-4210-a2ef-5f592244cad9/usr/pictures  \
    --exif-dirs
    
./generate_missing_jpg_copy.sh \
    --source /mnt/VolGroup00_LogVol00/usr/pictures  \
    --exif-dirs


./generate_missing_jpg_copy.sh \
    --source /discone/recovery/immagini  \
    --exif-dirs \
    --alt-exif-dir /discone/condiviso/Immagini/0000/sparse


./generate_missing_jpg_copy.sh \
    --source /run/media/spinelli/b312b29a-b137-4348-936f-8ce66353d02d/spinelli/condiviso  \
    --exif-dirs \
    --alt-exif-dir /discone/condiviso/Immagini/0000/sparse


```

