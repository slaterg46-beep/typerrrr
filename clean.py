import pandas as pd
import re

# Load your CSV
df = pd.read_csv('sentences.csv')

# Function to keep only alphanumeric characters
def clean_text(text):
    return re.sub(r'[^a-zA-Z0-9\s]', '', str(text))

# Apply to a specific column or the entire dataframe
df['darija'] = df['darija'].apply(clean_text)

# Save the cleaned file
df.to_csv('cleaned_file.csv', index=False)
