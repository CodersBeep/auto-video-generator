# Natural Earth map relief

The imagery comes from **Natural Earth I with Shaded Relief and Water**, version 3.2.0, at 1:50m scale.
The raster is in the public domain. [Dataset](https://www.naturalearthdata.com/downloads/50m-natural-earth-1/50m-natural-earth-i-with-shaded-relief-and-water/) · [Source ZIP](https://naturalearth.s3.amazonaws.com/50m_raster/NE1_50M_SR_W.zip) · [Terms of use](https://www.naturalearthdata.com/about/terms-of-use/)

The source ZIP has SHA-256 `9e85417223414bbed425aea5dca0f0b4c5661fc94d4f14494140a21a08dfa450`.
The TIFF and its world file place the outer edges at 180° W, 90° S, 180° E and 90° N. The
10,800 × 5,400 image was split into twelve columns and six rows of 900 × 900 pixels. Tile
`column-row.jpg` indices start at zero in the northwest. `world.jpg` was resized to 2,880 × 1,440
with Lanczos resampling. All JPEGs were exported from RGB with Pillow quality 80 and optimization enabled.
The JPEGs total 6,563,291 bytes.

The renderer serves these files locally. Wide views use the overview and the camera switches to the
visible full-detail tiles as it moves in. The imagery has 30 pixels per degree of source detail.
