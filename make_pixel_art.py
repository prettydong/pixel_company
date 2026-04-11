import sys
from PIL import Image, ImageDraw

def process_image(input_path, output_path):
    img = Image.open(input_path).convert("RGBA")
    
    # 1. Background Masking using Flood Fill
    # Create a separate mask image initialized to black (0)
    mask = Image.new("L", img.size, 0)
    
    # Draw object to floodfill on the mask. We need an image we can floodfill.
    # We will floodfill the transparent areas directly on a binary thresholded background or directly on the image?
    # Pillow's floodfill doesn't work well with transparency directly returning a mask.
    # Instead, let's floodfill the original image with a unique magic color, e.g. magenta (255, 0, 255, 255)
    
    magic_color = (255, 0, 255, 255)
    bg_color = img.getpixel((0, 0))
    
    ImageDraw.floodfill(img, xy=(0, 0), value=magic_color, thresh=50)
    ImageDraw.floodfill(img, xy=(img.width-1, 0), value=magic_color, thresh=50)
    ImageDraw.floodfill(img, xy=(0, img.height-1), value=magic_color, thresh=50)
    ImageDraw.floodfill(img, xy=(img.width-1, img.height-1), value=magic_color, thresh=50)
    
    data = img.getdata()
    new_data = []
    
    # Convert magic color to transparent
    for item in data:
        if item[0] == 255 and item[1] == 0 and item[2] == 255 and item[3] == 255:
            new_data.append((0, 0, 0, 0))
        else:
            new_data.append(item)
            
    img.putdata(new_data)
    
    # 2. Downsample to TRUE low resolution
    # GBA resolution is 240x160. A character is usually 64 to 96 pixels tall.
    # Anya's image is full body, but with padding. Let's crop it tightly first.
    bbox = img.getbbox()
    if bbox:
        img = img.crop(bbox)
        
    # Now resize so maximum dimension is ~96 pixels
    max_dim = 180
    ratio = max_dim / max(img.width, img.height)
    new_w = int(img.width * ratio)
    new_h = int(img.height * ratio)
    
    # Use bilinear to downsample so we don't drop details completely
    small_img = img.resize((new_w, new_h), resample=Image.BILINEAR)
    
    # 3. Quantize to 32 colors
    alpha = small_img.split()[3]
    rgb = small_img.convert("RGB")
    quantized = rgb.quantize(colors=32, method=Image.MEDIANCUT)
    quantized = quantized.convert("RGB")
    
    # 4. Merge alpha back
    final_small = Image.merge("RGBA", (
        quantized.split()[0],
        quantized.split()[1],
        quantized.split()[2],
        alpha
    ))
    
    # 5. Save the TRUE low resolution image
    final_small.save(output_path, "PNG")
    print(f"Processed into true pixel art. New size: {final_small.size}")

if __name__ == "__main__":
    process_image(sys.argv[1], sys.argv[2])
