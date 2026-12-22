package main

// Sensor checks from two test photos, both full-size JPEGs straight off the camera:
//   - Dead and hot pixels: a photo with the lens cap on (dark). Any bright dot in a black photo is a stuck pixel.
//   - Sensor dust: a photo of a plain white wall or sky, at the smallest aperture (f/16 to f/22), slightly out of
//     focus. Dust shows as soft dark spots against the brightness around them.
// The photos are only looked at in memory and never kept.

import (
	"bytes"
	"errors"
	"fmt"
	"image"
	"image/jpeg"
)

type sensorResult struct {
	Width  int     `json:"width"`
	Height int     `json:"height"`
	Spots  int     `json:"spots"` // dead pixels, or dust spots
	Mean   float64 `json:"mean"`  // average brightness 0-255
	Rows   []Row   `json:"rows"`
}

// luma gives each pixel's brightness, 0-255, from any decoded JPEG.
func luma(img image.Image) ([]uint8, int, int) {
	b := img.Bounds()
	w, h := b.Dx(), b.Dy()
	out := make([]uint8, w*h)
	if y, ok := img.(*image.YCbCr); ok {
		for r := 0; r < h; r++ {
			copy(out[r*w:(r+1)*w], y.Y[r*y.YStride:r*y.YStride+w])
		}
		return out, w, h
	}
	for r := 0; r < h; r++ {
		for c := 0; c < w; c++ {
			R, G, B, _ := img.At(b.Min.X+c, b.Min.Y+r).RGBA()
			out[r*w+c] = uint8((299*R + 587*G + 114*B) / 1000 >> 8)
		}
	}
	return out, w, h
}

func decode(photo []byte) ([]uint8, int, int, error) {
	img, err := jpeg.Decode(bytes.NewReader(photo))
	if err != nil {
		return nil, 0, 0, errors.New("That isn't a JPEG photo. Set the camera to JPEG (or RAW + JPEG) and use the .JPG file")
	}
	y, w, h := luma(img)
	if w*h < 2_000_000 {
		return nil, 0, 0, errors.New("That photo is too small. Use the full-size photo straight off the camera")
	}
	return y, w, h, nil
}

// deadPixels counts bright dots in a lens-cap photo. Neighbouring bright pixels count once.
func deadPixels(photo []byte) (sensorResult, error) {
	y, w, h, err := decode(photo)
	if err != nil {
		return sensorResult{}, err
	}
	var sum float64
	for _, v := range y {
		sum += float64(v)
	}
	r := sensorResult{Width: w, Height: h, Mean: sum / float64(len(y))}
	if r.Mean > 40 {
		return r, errors.New("That photo isn't dark. Put the lens cap on, or cover the lens, and take it again")
	}
	limit := uint8(min(255, r.Mean+80))
	seen := make([]bool, len(y))
	for i, v := range y {
		if v < limit || seen[i] {
			continue
		}
		r.Spots++
		// Mark this dot (JPEG spreads one pixel over a few), so it's counted once.
		x0, y0 := i%w, i/w
		for dy := -3; dy <= 3; dy++ {
			for dx := -3; dx <= 3; dx++ {
				if x, yy := x0+dx, y0+dy; x >= 0 && x < w && yy >= 0 && yy < h {
					seen[yy*w+x] = true
				}
			}
		}
	}
	switch {
	case r.Spots == 0:
		r.Rows = append(r.Rows, Row{"Dead or stuck pixels", "None", "pass"})
	case r.Spots <= 3:
		r.Rows = append(r.Rows, Row{"Dead or stuck pixels", fmt.Sprintf("%d. Usually unnoticeable, and the camera's pixel mapping can often fix them", r.Spots), "check"})
	default:
		r.Rows = append(r.Rows, Row{"Dead or stuck pixels", fmt.Sprintf("%d", r.Spots), "fail"})
	}
	return r, nil
}

// sensorDust finds soft dark spots in a photo of a plain bright surface. It compares each patch with the average
// of a wide area around it, so a darker corner (vignetting) isn't counted as dust.
func sensorDust(photo []byte) (sensorResult, error) {
	y, w, h, err := decode(photo)
	if err != nil {
		return sensorResult{}, err
	}
	// Shrink to cells of 8x8, then compare each cell with the area 15 cells wide around it.
	const cell, wide = 8, 7
	cw, ch := w/cell, h/cell
	small := make([]float64, cw*ch)
	var sum float64
	for r := 0; r < ch*cell; r++ {
		for c := 0; c < cw*cell; c++ {
			small[(r/cell)*cw+c/cell] += float64(y[r*w+c])
		}
	}
	for i := range small {
		small[i] /= cell * cell
		sum += small[i]
	}
	res := sensorResult{Width: w, Height: h, Mean: sum / float64(len(small))}
	if res.Mean < 110 {
		return res, errors.New("That photo is too dark. Photograph a plain white wall or the sky, filling the whole frame")
	}
	// Running sums make the wide average quick, even on a 45-megapixel photo.
	in := make([]float64, (cw+1)*(ch+1))
	for r := 0; r < ch; r++ {
		for c := 0; c < cw; c++ {
			in[(r+1)*(cw+1)+c+1] = small[r*cw+c] + in[r*(cw+1)+c+1] + in[(r+1)*(cw+1)+c] - in[r*(cw+1)+c]
		}
	}
	area := func(r0, c0, r1, c1 int) float64 {
		r0, c0, r1, c1 = max(r0, 0), max(c0, 0), min(r1, ch), min(c1, cw)
		n := float64((r1 - r0) * (c1 - c0))
		return (in[r1*(cw+1)+c1] - in[r0*(cw+1)+c1] - in[r1*(cw+1)+c0] + in[r0*(cw+1)+c0]) / n
	}
	seen := make([]bool, len(small))
	edge := 2 // the outer edge of a photo is too uneven to judge
	for r := edge; r < ch-edge; r++ {
		for c := edge; c < cw-edge; c++ {
			i := r*cw + c
			if seen[i] {
				continue
			}
			around := area(r-wide, c-wide, r+wide+1, c+wide+1)
			if small[i] > around*0.94 { // dust is at least 6% darker than its surroundings
				continue
			}
			res.Spots++
			for dr := -4; dr <= 4; dr++ {
				for dc := -4; dc <= 4; dc++ {
					if rr, cc := r+dr, c+dc; rr >= 0 && rr < ch && cc >= 0 && cc < cw {
						seen[rr*cw+cc] = true
					}
				}
			}
		}
	}
	switch {
	case res.Spots == 0:
		res.Rows = append(res.Rows, Row{"Sensor dust", "None seen", "pass"})
	case res.Spots <= 5:
		res.Rows = append(res.Rows, Row{"Sensor dust", fmt.Sprintf("%d small %s. A sensor clean would remove them", res.Spots, map[bool]string{true: "spot", false: "spots"}[res.Spots == 1]), "check"})
	default:
		res.Rows = append(res.Rows, Row{"Sensor dust", fmt.Sprintf("%d spots. Needs a sensor clean", res.Spots), "check"})
	}
	return res, nil
}
