import sys
from PIL import Image

def remove_green(input_path, output_path):
    img = Image.open(input_path).convert("RGBA")
    data = img.getdata()
    
    new_data = []
    for item in data:
        # Green screen is (0, 255, 0), let's allow a small threshold for antialiasing
        if item[1] > 200 and item[0] < 50 and item[2] < 50:
            new_data.append((255, 255, 255, 0))
        else:
            new_data.append(item)
            
    img.putdata(new_data)
    img.save(output_path, "PNG")
    print("Masking complete.")

if __name__ == "__main__":
    remove_green(sys.argv[1], sys.argv[2])
