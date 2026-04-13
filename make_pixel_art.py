import sys
from PIL import Image
from rembg import remove, new_session

def process_image(input_path, output_path):
    print("Loading image...")
    # Load the original image
    raw_img = Image.open(input_path)
    
    print("Removing background using rembg...")
    # 1. Background Masking using robust AI background removal (rembg)
    # Using u2netp session to ensure good quality human cutout with a fast lightweight model
    session = new_session("u2netp")
    # rembg provides an alpha-matted image exactly of the foreground subject
    img = remove(raw_img, session=session)
    
    print("Background removed. Creating pixel art downsampling...")
    # 2. Downsample to TRUE low resolution
    # Let's crop it tightly to the bounding box first
    bbox = img.getbbox()
    if bbox:
        img = img.crop(bbox)
        
    # Now resize so maximum dimension is ~180 pixels (height)
    max_dim = 180
    ratio = max_dim / max(img.width, img.height)
    new_w = int(img.width * ratio)
    new_h = int(img.height * ratio)
    
    # Use bilinear to downsample so we don't drop details completely, yielding a tiny pixel canvas
    small_img = img.resize((new_w, new_h), resample=Image.BILINEAR)
    
    # We skipped severe 32-color quantization in favor of full 24-bit detail as requested by the user
    final_small = small_img
    
    # 4. Save the TRUE low resolution pixel art image
    # Note: no upscaling here, the browser will use CSS image-rendering: pixelated
    final_small.save(output_path, "PNG")
    print(f"Processed into true pixel art. New size: {final_small.size}")

if __name__ == "__main__":
    process_image(sys.argv[1], sys.argv[2])
