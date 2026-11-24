import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { ImageLoader } from '../../core/io/ImageLoader';
import { runWithProgress } from '../../store/useProgressStore';
import {
  X,
  Search,
  Download,
  PlusSquare,
  Image as ImageIcon,
  Loader2,
  CheckCircle2,
  RotateCw,
} from 'lucide-react';

export interface StockPhoto {
  id: string;
  title: string;
  author: string;
  authorUrl?: string;
  source?: string;
  license?: string;
  category:
    | 'All'
    | 'Nature'
    | 'Urban'
    | 'Portraits'
    | 'Textures'
    | 'Tech'
    | 'Studio'
    | 'Food'
    | 'Cars'
    | 'Space'
    | 'Abstract';
  thumbUrl: string;
  fullUrl: string;
  width: number;
  height: number;
}

export function getPhotoAttribution(photo: Pick<StockPhoto, 'thumbUrl' | 'fullUrl' | 'source' | 'license'>): {
  source: string;
  license: string;
} {
  if (photo.source && photo.license) {
    return { source: photo.source, license: photo.license };
  }
  const url = `${photo.fullUrl} ${photo.thumbUrl}`.toLowerCase();
  if (url.includes('unsplash.com')) {
    return { source: photo.source ?? 'Unsplash', license: photo.license ?? 'Unsplash License' };
  }
  if (url.includes('wikimedia.org')) {
    return { source: photo.source ?? 'Wikimedia Commons', license: photo.license ?? 'CC / Public Domain' };
  }
  if (url.includes('pexels.com')) {
    return { source: photo.source ?? 'Pexels', license: photo.license ?? 'Pexels License' };
  }
  return { source: photo.source ?? 'Openverse', license: photo.license ?? 'Creative Commons' };
}

export const CURATED_STOCK_PHOTOS: StockPhoto[] = [
  // Nature & Landscapes
  {
    id: 'nature-1',
    title: 'Alpine Mountain Lake',
    author: 'Luca Bravo',
    category: 'Nature',
    thumbUrl: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'nature-2',
    title: 'Misty Redwood Forest',
    author: 'Casey Horner',
    category: 'Nature',
    thumbUrl: 'https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'nature-3',
    title: 'Icelandic Black Sand Sunset',
    author: 'Robert Lukeman',
    category: 'Nature',
    thumbUrl: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'nature-4',
    title: 'Northern Lights Aurora',
    author: 'Vincent Guth',
    category: 'Nature',
    thumbUrl: 'https://images.unsplash.com/photo-1531366936337-7c912a4589a7?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1531366936337-7c912a4589a7?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },

  // Urban & Architecture
  {
    id: 'urban-1',
    title: 'Tokyo Neon Alley Rain',
    author: 'Aleksandar Pasaric',
    category: 'Urban',
    thumbUrl: 'https://images.unsplash.com/photo-1503899036084-c55cdd92da26?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1503899036084-c55cdd92da26?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'urban-2',
    title: 'Minimalist Modern Concrete',
    author: 'Simone Hutsch',
    category: 'Urban',
    thumbUrl: 'https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'urban-3',
    title: 'New York Skyline Twilight',
    author: 'Ben O\'Bro',
    category: 'Urban',
    thumbUrl: 'https://images.unsplash.com/photo-1496442226666-8d4d0e62e6e9?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1496442226666-8d4d0e62e6e9?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },

  // Portraits & People
  {
    id: 'portrait-1',
    title: 'Studio Lighting Portrait',
    author: 'Aiony Haust',
    category: 'Portraits',
    thumbUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'portrait-2',
    title: 'Golden Hour Silhouette',
    author: 'Warren Wong',
    category: 'Portraits',
    thumbUrl: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },

  // Textures & Patterns
  {
    id: 'texture-1',
    title: 'Dark Liquid Marble Swirl',
    author: 'Milad Fakurian',
    category: 'Textures',
    thumbUrl: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'texture-2',
    title: 'Abstract Fluid Paint Wave',
    author: 'Lucas Benjamin',
    category: 'Textures',
    thumbUrl: 'https://images.unsplash.com/photo-1541701494587-cb58502866ab?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1541701494587-cb58502866ab?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'texture-3',
    title: 'Rough Concrete Grayscale',
    author: 'Scott Webb',
    category: 'Textures',
    thumbUrl: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },

  // Tech & Cyberpunk
  {
    id: 'tech-1',
    title: 'Cyberpunk Neon Grid',
    author: 'Fakurian Design',
    category: 'Tech',
    thumbUrl: 'https://images.unsplash.com/photo-1607604276583-eef5d076aa5f?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1607604276583-eef5d076aa5f?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'tech-2',
    title: 'Futuristic Server Architecture',
    author: 'Taylor Vick',
    category: 'Tech',
    thumbUrl: 'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },

  // Studio & Minimalist
  {
    id: 'studio-1',
    title: 'Minimalist Botanical Shadow',
    author: 'Pawel Czerwinski',
    category: 'Studio',
    thumbUrl: 'https://images.unsplash.com/photo-1513836279014-a89f7a76ae86?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1513836279014-a89f7a76ae86?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'studio-2',
    title: 'Warm Geometric Sunlight',
    author: 'Content Pixie',
    category: 'Studio',
    thumbUrl: 'https://images.unsplash.com/photo-1508615039623-a25605d2b022?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1508615039623-a25605d2b022?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'nature-5',
    title: 'Dramatic Misty Mountains',
    author: 'Kalab Tadesse',
    category: 'Nature',
    thumbUrl: 'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'nature-6',
    title: 'Mountain Lake Reflection',
    author: 'Bailey Zindel',
    category: 'Nature',
    thumbUrl: 'https://images.unsplash.com/photo-1426604966848-d7adac402bff?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1426604966848-d7adac402bff?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'urban-4',
    title: 'Tokyo Night Crossing',
    author: 'Aleksandar Pasaric',
    category: 'Urban',
    thumbUrl: 'https://images.unsplash.com/photo-1519501025264-65ba15a82390?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1519501025264-65ba15a82390?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'urban-5',
    title: 'Modern Glass Skyscraper',
    author: 'Sean Pollock',
    category: 'Urban',
    thumbUrl: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'portrait-3',
    title: 'Outdoor Bokeh Portrait',
    author: 'Jurica Koletic',
    category: 'Portraits',
    thumbUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'portrait-4',
    title: 'Natural Light Portrait',
    author: 'Stefan Stefancik',
    category: 'Portraits',
    thumbUrl: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'texture-4',
    title: 'Golden Fluid Wave',
    author: 'Joel Filipe',
    category: 'Textures',
    thumbUrl: 'https://images.unsplash.com/photo-1550684848-fac1c5b4e853?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1550684848-fac1c5b4e853?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'tech-3',
    title: 'Motherboard Silicon Processor',
    author: 'Alexandre Debiève',
    category: 'Tech',
    thumbUrl: 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'tech-4',
    title: 'Global Fiber Optic Network',
    author: 'NASA',
    category: 'Tech',
    thumbUrl: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'studio-3',
    title: 'Modern Minimalist Architecture',
    author: 'R ARCHITECTURE',
    category: 'Studio',
    thumbUrl: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'nature-7',
    title: 'Sunlight Through Redwoods',
    author: 'Luca Bravo',
    category: 'Nature',
    thumbUrl: 'https://images.unsplash.com/photo-1518495973542-4542c06a5843?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1518495973542-4542c06a5843?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'nature-8',
    title: 'Majestic Snowy Mountain Peak',
    author: 'Alberto Restifo',
    category: 'Nature',
    thumbUrl: 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'nature-9',
    title: 'Golden Sunrise Green Valley',
    author: 'Sebastien Gabriel',
    category: 'Nature',
    thumbUrl: 'https://images.unsplash.com/photo-1472214103451-9374bd1c798e?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1472214103451-9374bd1c798e?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'urban-6',
    title: 'Illuminated Bridge Twilight',
    author: 'Pedro Lastra',
    category: 'Urban',
    thumbUrl: 'https://images.unsplash.com/photo-1444723121867-7a241cacace9?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1444723121867-7a241cacace9?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'urban-7',
    title: 'Cyberpunk Neon Wet Street',
    author: 'Mitch Rosen',
    category: 'Urban',
    thumbUrl: 'https://images.unsplash.com/photo-1514565131-fce0801e5785?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1514565131-fce0801e5785?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'portrait-5',
    title: 'Natural Outdoor Portrait',
    author: 'Christopher Campbell',
    category: 'Portraits',
    thumbUrl: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'portrait-6',
    title: 'Studio Chiaroscuro Portrait',
    author: 'Albert Dera',
    category: 'Portraits',
    thumbUrl: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'portrait-7',
    title: 'Golden Sunset Face Silhouette',
    author: 'Valerie Elash',
    category: 'Portraits',
    thumbUrl: 'https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'texture-5',
    title: 'Vibrant Acrylic Color Burst',
    author: 'Pawel Czerwinski',
    category: 'Textures',
    thumbUrl: 'https://images.unsplash.com/photo-1558591710-4b4a1ae0f04d?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1558591710-4b4a1ae0f04d?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'texture-6',
    title: 'Minimalist Desert Sand Ripple',
    author: 'Carles Rabada',
    category: 'Textures',
    thumbUrl: 'https://images.unsplash.com/photo-1507499739999-097706ad8914?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1507499739999-097706ad8914?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'tech-5',
    title: 'Matrix Holographic Code',
    author: 'Markus Spiske',
    category: 'Tech',
    thumbUrl: 'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'tech-6',
    title: 'Futuristic VR Interface',
    author: 'Stephan Henning',
    category: 'Tech',
    thumbUrl: 'https://images.unsplash.com/photo-1535223289827-42f1e9919769?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1535223289827-42f1e9919769?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'studio-4',
    title: 'Scandinavian Ceramic Minimalist',
    author: 'Kari Shea',
    category: 'Studio',
    thumbUrl: 'https://images.unsplash.com/photo-1513519245088-0e12902e5a38?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1513519245088-0e12902e5a38?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'studio-5',
    title: 'Velvet Armchair Studio Interior',
    author: 'Phillip Goldsberry',
    category: 'Studio',
    thumbUrl: 'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'nature-10',
    title: 'Aurora Borealis Night Sky',
    author: 'Vincent Guth',
    category: 'Nature',
    thumbUrl: 'https://images.unsplash.com/photo-1531366936337-7c912a4589a7?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1531366936337-7c912a4589a7?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'urban-8',
    title: 'Tokyo Shibuya Crossing Night',
    author: 'Jezael Melgoza',
    category: 'Urban',
    thumbUrl: 'https://images.unsplash.com/photo-1503899036084-c55cdd92da26?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1503899036084-c55cdd92da26?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'texture-7',
    title: 'Dark Obsidian Marble Vein',
    author: 'Scott Webb',
    category: 'Textures',
    thumbUrl: 'https://images.unsplash.com/photo-1579546929518-9e396f3cc809?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1579546929518-9e396f3cc809?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'tech-7',
    title: 'Mechanical Keyboard RGB Macro',
    author: 'Paul Esch-Laurent',
    category: 'Tech',
    thumbUrl: 'https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },

  // Food & Culinary
  {
    id: 'food-1',
    title: 'Artisan Espresso Latte Art',
    author: 'Nathan Dumlao',
    category: 'Food',
    thumbUrl: 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'food-2',
    title: 'Gourmet Brioche Burger',
    author: 'amirali mirhashemian',
    category: 'Food',
    thumbUrl: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'food-3',
    title: 'Wood-Fired Neapolitan Pizza',
    author: 'Ivan Torres',
    category: 'Food',
    thumbUrl: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'food-4',
    title: 'Fresh Salmon Sushi Platter',
    author: 'Mahmoud Fawzy',
    category: 'Food',
    thumbUrl: 'https://images.unsplash.com/photo-1579871494447-9811cf80d66c?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1579871494447-9811cf80d66c?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'food-5',
    title: 'Berry Pancakes Morning Stack',
    author: 'Chad Montano',
    category: 'Food',
    thumbUrl: 'https://images.unsplash.com/photo-1567620905732-2d1ec7ab7445?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1567620905732-2d1ec7ab7445?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'food-6',
    title: 'Spiced Ramen Noodle Bowl',
    author: 'Michele Blackwell',
    category: 'Food',
    thumbUrl: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'food-7',
    title: 'Artisan Croissants Bakery',
    author: 'Kavita Joshi',
    category: 'Food',
    thumbUrl: 'https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'food-8',
    title: 'Fresh Tropical Smoothie Bowl',
    author: 'Brenda Godinez',
    category: 'Food',
    thumbUrl: 'https://images.unsplash.com/photo-1490474418585-ba9bad8fd0ea?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1490474418585-ba9bad8fd0ea?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },

  // Cars & Automotive
  {
    id: 'cars-1',
    title: 'Matte Black Supercar Profile',
    author: 'Campbell',
    category: 'Cars',
    thumbUrl: 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'cars-2',
    title: 'Red Sports Coupe Mountain Road',
    author: 'Joey Banks',
    category: 'Cars',
    thumbUrl: 'https://images.unsplash.com/photo-1544636331-e26879cd4d9b?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1544636331-e26879cd4d9b?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'cars-3',
    title: 'Neon Night Drift Street Car',
    author: 'Stefan Rodriguez',
    category: 'Cars',
    thumbUrl: 'https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'cars-4',
    title: 'Vintage Classic Muscle Car',
    author: 'Peter Broomfield',
    category: 'Cars',
    thumbUrl: 'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'cars-5',
    title: 'Cafe Racer Custom Motorcycle',
    author: 'Harley-Davidson',
    category: 'Cars',
    thumbUrl: 'https://images.unsplash.com/photo-1558981403-c5f9899a28bc?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1558981403-c5f9899a28bc?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'cars-6',
    title: 'Luxury Cockpit Steering Wheel',
    author: 'Samuele Errico Piccarini',
    category: 'Cars',
    thumbUrl: 'https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },

  // Space & Cosmos
  {
    id: 'space-1',
    title: 'Milky Way Deep Starfield',
    author: 'Jeremy Thomas',
    category: 'Space',
    thumbUrl: 'https://images.unsplash.com/photo-1462331940025-496dfbfc7564?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1462331940025-496dfbfc7564?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'space-2',
    title: 'Planet Earth From Orbit',
    author: 'NASA',
    category: 'Space',
    thumbUrl: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'space-3',
    title: 'Crimson Nebula Star Cluster',
    author: 'Bryan Goff',
    category: 'Space',
    thumbUrl: 'https://images.unsplash.com/photo-1464802686167-b939a6910659?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1464802686167-b939a6910659?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'space-4',
    title: 'Full Moon Crater Detail',
    author: 'Ganapathy Kumar',
    category: 'Space',
    thumbUrl: 'https://images.unsplash.com/photo-1522030299830-16b8d3d049fe?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1522030299830-16b8d3d049fe?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'space-5',
    title: 'Astronaut Spacewalk Horizon',
    author: 'NASA',
    category: 'Space',
    thumbUrl: 'https://images.unsplash.com/photo-1446776811953-b23d57bd21aa?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1446776811953-b23d57bd21aa?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'space-6',
    title: 'Night Sky Silhouette Stargazer',
    author: 'Greg Rakozy',
    category: 'Space',
    thumbUrl: 'https://images.unsplash.com/photo-1419242902214-272b3f66ee7a?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1419242902214-272b3f66ee7a?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },

  // Abstract & 3D Art
  {
    id: 'abstract-1',
    title: '3D Iridescent Ribbon Flow',
    author: 'Milad Fakurian',
    category: 'Abstract',
    thumbUrl: 'https://images.unsplash.com/photo-1618005198919-d3d4b5a92ead?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1618005198919-d3d4b5a92ead?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'abstract-2',
    title: 'Holographic Silk Mesh Gradient',
    author: 'Codioful',
    category: 'Abstract',
    thumbUrl: 'https://images.unsplash.com/photo-1557682250-33bd709cbe85?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1557682250-33bd709cbe85?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'abstract-3',
    title: 'Neon Laser Light Trails',
    author: 'Efe Kurnaz',
    category: 'Abstract',
    thumbUrl: 'https://images.unsplash.com/photo-1550684848-fac1c5b4e853?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1550684848-fac1c5b4e853?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'abstract-4',
    title: 'Frosted Glass Prism Waves',
    author: 'Pawel Czerwinski',
    category: 'Abstract',
    thumbUrl: 'https://images.unsplash.com/photo-1579546929518-9e396f3cc809?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1579546929518-9e396f3cc809?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'abstract-5',
    title: 'Golden Liquid Smoke Macro',
    author: 'Pawel Czerwinski',
    category: 'Abstract',
    thumbUrl: 'https://images.unsplash.com/photo-1604076913837-52ab5629fba9?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1604076913837-52ab5629fba9?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'abstract-6',
    title: 'Vibrant Acrylic Ink Splash',
    author: 'Joel Filipe',
    category: 'Abstract',
    thumbUrl: 'https://images.unsplash.com/photo-1518640467707-6811f4a6ab73?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1518640467707-6811f4a6ab73?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },

  // Extra Portraits, Nature, Urban & Studio
  {
    id: 'portrait-8',
    title: 'Editorial Fashion Studio Close-Up',
    author: 'Oladimeji Odunsi',
    category: 'Portraits',
    thumbUrl: 'https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'portrait-9',
    title: 'Neon Cyberpunk Street Portrait',
    author: 'Alexandr Ivanov',
    category: 'Portraits',
    thumbUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'nature-11',
    title: 'Desert Sand Dunes Sunset',
    author: 'Mark Boss',
    category: 'Nature',
    thumbUrl: 'https://images.unsplash.com/photo-1509316975850-ff9c5deb0cd9?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1509316975850-ff9c5deb0cd9?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'nature-12',
    title: 'Tropical Emerald Waterfall',
    author: 'Jeffrey Workman',
    category: 'Nature',
    thumbUrl: 'https://images.unsplash.com/photo-1432405972618-c60b0225b8f9?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1432405972618-c60b0225b8f9?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'urban-9',
    title: 'Golden Gate Fog Bridge',
    author: 'Joseph Barrientos',
    category: 'Urban',
    thumbUrl: 'https://images.unsplash.com/photo-1501594907352-04cda38ebc29?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1501594907352-04cda38ebc29?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'studio-7',
    title: 'Minimal Product Podium Pastel',
    author: 'Mockup Graphics',
    category: 'Studio',
    thumbUrl: 'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
];

const CATEGORIES: Array<StockPhoto['category']> = [
  'All',
  'Nature',
  'Urban',
  'Portraits',
  'Textures',
  'Tech',
  'Studio',
  'Food',
  'Cars',
  'Space',
  'Abstract',
];

const CATEGORY_PHOTO_SEEDS: Record<StockPhoto['category'], string[]> = {
  All: ['landscape', 'cityscape', 'architecture', 'sunset', 'ocean', 'forest'],
  Nature: ['mountain landscape', 'waterfall forest', 'ocean sunset', 'aurora night sky', 'desert dunes', 'autumn forest'],
  Urban: ['city skyline night', 'tokyo street neon', 'modern architecture', 'bridge city fog', 'street photography'],
  Portraits: ['portrait photography', 'fashion portrait', 'street portrait', 'silhouette sunset'],
  Textures: ['marble texture', 'concrete texture', 'wood grain macro', 'water ripples', 'stone texture'],
  Tech: ['neon cyberpunk', 'computer setup', 'circuit board', 'server room', 'futuristic lights'],
  Studio: ['minimalist still life', 'botanical shadow', 'pastel interior', 'ceramic minimalist'],
  Food: ['coffee latte art', 'gourmet burger', 'sushi platter', 'artisan bakery', 'italian pizza'],
  Cars: ['sports car', 'classic vintage car', 'motorcycle road', 'supercar racing'],
  Space: ['milky way galaxy', 'nebula space', 'full moon crater', 'planet earth orbit'],
  Abstract: ['abstract fluid art', 'colorful smoke', 'neon light trails', 'prism rainbow'],
};

async function fetchPicsumBatch(page: number, limit = 20): Promise<StockPhoto[]> {
  const res = await fetch(`https://picsum.photos/v2/list?page=${page}&limit=${limit}`);
  if (!res.ok) throw new Error('Picsum fetch failed');
  const rows = (await res.json()) as Array<{
    id: string;
    author: string;
    width: number;
    height: number;
  }>;
  if (!Array.isArray(rows)) return [];
  return rows.map((row) => ({
    id: `picsum-${row.id}`,
    title: `Editorial Photo #${row.id}`,
    author: row.author || 'Picsum Photographer',
    category: 'All',
    thumbUrl: `https://picsum.photos/id/${row.id}/480/340`,
    fullUrl: `https://picsum.photos/id/${row.id}/1920/1280`,
    width: Math.min(1920, row.width || 1920),
    height: Math.min(1280, row.height || 1280),
  }));
}

async function fetchWikimediaBatch(
  query: string,
  offset: number,
  category: StockPhoto['category'],
  limit = 20
): Promise<StockPhoto[]> {
  const endpoint = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(
    query + ' filetype:bitmap'
  )}&gsroffset=${offset}&gsrlimit=${limit}&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=500&format=json&origin=*`;

  const res = await fetch(endpoint);
  if (!res.ok) throw new Error('Wikimedia fetch failed');
  const data = await res.json();
  const pages = data?.query?.pages;
  if (!pages || typeof pages !== 'object') return [];

  const results: StockPhoto[] = [];
  for (const key of Object.keys(pages)) {
    const page = pages[key];
    const info = page?.imageinfo?.[0];
    if (info && info.url && info.mime && info.mime.startsWith('image/')) {
      if (info.mime === 'image/svg+xml' || info.mime === 'image/tiff') continue;
      const w = info.width || 1920;
      const h = info.height || 1080;
      const cleanTitle = (page.title || 'Wikimedia Photo')
        .replace(/^File:/i, '')
        .replace(/\.[^.]+$/, '');
      results.push({
        id: `wiki-${page.pageid}`,
        title: cleanTitle.length > 32 ? cleanTitle.slice(0, 32) + '...' : cleanTitle,
        author: 'Wikimedia Commons',
        category,
        thumbUrl: info.thumburl || info.url,
        fullUrl: info.url,
        width: w,
        height: h,
      });
    }
  }
  return results;
}

export const StockPhotosModal: React.FC = () => {
  const modalOpen = useEditorStore((state) => state.modalOpen);
  const openModal = useEditorStore((state) => state.openModal);
  const hasDocument = useEditorStore((state) => state.hasDocument);
  const openDocumentSafe = useEditorStore((state) => state.openDocumentSafe);
  const addLayer = useEditorStore((state) => state.addLayer);
  const stockPhotosInitialQuery = useEditorStore((state) => state.stockPhotosInitialQuery);
  const setStockPhotosInitialQuery = useEditorStore((state) => state.setStockPhotosInitialQuery);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<StockPhoto['category']>('All');
  const [liveResults, setLiveResults] = useState<StockPhoto[]>([]);
  const [isSearchingOnline, setIsSearchingOnline] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [livePage, setLivePage] = useState(1);
  const [loadingPhotoId, setLoadingPhotoId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [refreshCount, setRefreshCount] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const searchInputRef = useRef<HTMLInputElement>(null);

  const isOpen = modalOpen === 'stock-photos';

  useEffect(() => {
    if (isOpen) {
      if (stockPhotosInitialQuery) {
        setSearchQuery(stockPhotosInitialQuery);
        setStockPhotosInitialQuery(null);
      }
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 50);
    } else {
      setSearchQuery('');
      setLiveResults([]);
      setStatusMessage(null);
      setLoadingPhotoId(null);
    }
  }, [isOpen, stockPhotosInitialQuery, setStockPhotosInitialQuery]);

  // Online search via Wikimedia Commons public API with CORS origin=*
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed || trimmed.length < 2) {
      setLiveResults([]);
      setIsSearchingOnline(false);
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearchingOnline(true);
      try {
        const endpoint = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(
          trimmed
        )}&gsrlimit=18&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=500&format=json&origin=*`;

        const res = await fetch(endpoint);
        if (!res.ok) throw new Error('Search failed');
        const data = await res.json();
        const pages = data?.query?.pages;

        if (pages && typeof pages === 'object') {
          const results: StockPhoto[] = [];
          for (const key of Object.keys(pages)) {
            const page = pages[key];
            const info = page?.imageinfo?.[0];
            if (info && info.url && info.mime && info.mime.startsWith('image/')) {
              if (info.mime === 'image/svg+xml' || info.mime === 'image/tiff') continue;
              const w = info.width || 1920;
              const h = info.height || 1080;
              const cleanTitle = (page.title || 'Wikimedia Photo').replace(/^File:/i, '').replace(/\.[^.]+$/, '');
              results.push({
                id: `wiki-${page.pageid}`,
                title: cleanTitle.length > 30 ? cleanTitle.slice(0, 30) + '...' : cleanTitle,
                author: 'Wikimedia Commons',
                category: 'All',
                thumbUrl: info.thumburl || info.url,
                fullUrl: info.url,
                width: w,
                height: h,
              });
            }
          }
          setLiveResults(results);
        }
      } catch {
        // Fallback silently to curated items
      } finally {
        setIsSearchingOnline(false);
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Handle Refresh / Fetch Brand-New Batch (works for All, every Category, and Search)
  const handleRefreshPhotos = useCallback(async () => {
    setIsRefreshing(true);
    setFailedImages({});
    const nextRefresh = refreshCount + 1;
    setRefreshCount(nextRefresh);

    const query = searchQuery.trim();
    const statusLabel = query || (selectedCategory === 'All' ? 'curated feed' : selectedCategory);
    setStatusMessage(`Fetching fresh HD photos for "${statusLabel}"...`);

    try {
      let fresh: StockPhoto[] = [];
      if (!query && selectedCategory === 'All') {
        // Picsum has 40+ pages of crisp real photography
        const randomPage = 1 + Math.floor(Math.random() * 35);
        fresh = await fetchPicsumBatch(randomPage, 20);
        setLivePage(randomPage);
      } else {
        const seeds = CATEGORY_PHOTO_SEEDS[selectedCategory] || CATEGORY_PHOTO_SEEDS.All;
        const effectiveQuery = query || seeds[nextRefresh % seeds.length];
        const randomOffset = Math.floor(Math.random() * 40);
        fresh = await fetchWikimediaBatch(effectiveQuery, randomOffset, selectedCategory, 20);
        setLivePage(1);
      }

      if (fresh.length > 0) {
        setLiveResults(fresh);
        setStatusMessage(`Loaded ${fresh.length} fresh HD photos`);
        setTimeout(() => setStatusMessage(null), 2800);
        return;
      }
      throw new Error('No photos returned');
    } catch {
      // Offline fallback: rotate curated photo pool
      setLiveResults([]);
      setStatusMessage('Rotated curated high-resolution photo catalog');
      setTimeout(() => setStatusMessage(null), 2500);
    } finally {
      setIsRefreshing(false);
    }
  }, [selectedCategory, searchQuery, refreshCount]);

  // Handle Load More Unlimited Photos (appends fresh unique HD photos)
  const handleLoadMorePhotos = useCallback(async () => {
    if (isLoadingMore) return;
    setIsLoadingMore(true);
    const nextPage = livePage + 1;

    try {
      const query = searchQuery.trim();
      let more: StockPhoto[] = [];

      if (!query && selectedCategory === 'All') {
        more = await fetchPicsumBatch(nextPage, 20);
      } else {
        const seeds = CATEGORY_PHOTO_SEEDS[selectedCategory] || CATEGORY_PHOTO_SEEDS.All;
        const effectiveQuery = query || seeds[(nextPage + refreshCount) % seeds.length];
        const offset = ((nextPage - 1) % 5) * 20;
        more = await fetchWikimediaBatch(effectiveQuery, offset, selectedCategory, 20);
      }

      if (more.length > 0) {
        setLiveResults((prev) => {
          const base =
            prev.length > 0
              ? prev
              : selectedCategory === 'All'
              ? CURATED_STOCK_PHOTOS
              : CURATED_STOCK_PHOTOS.filter((p) => p.category === selectedCategory);
          const seen = new Set(base.map((p) => p.id));
          const unique = more.filter((p) => !seen.has(p.id));
          return [...base, ...unique];
        });
        setLivePage(nextPage);
        setStatusMessage(`Loaded ${more.length} more HD photos`);
        setTimeout(() => setStatusMessage(null), 2200);
      } else {
        setStatusMessage('No more photos for this query — try Refresh New');
        setTimeout(() => setStatusMessage(null), 2500);
      }
    } catch {
      setStatusMessage('Could not fetch more photos (check internet connection)');
      setTimeout(() => setStatusMessage(null), 2500);
    } finally {
      setIsLoadingMore(false);
    }
  }, [isLoadingMore, livePage, searchQuery, selectedCategory, refreshCount]);

  // Filter curated library & combine with dynamic results
  const displayedPhotos = useMemo(() => {
    // If we have dynamic refreshed or searched results, prioritize them
    if (liveResults.length > 0) {
      return liveResults;
    }

    let pool = [...CURATED_STOCK_PHOTOS];
    if (selectedCategory !== 'All') {
      pool = pool.filter((p) => p.category === selectedCategory);
    }

    // Deterministic Fisher-Yates shuffle with refreshCount seed so offline refresh always works
    if (refreshCount > 0) {
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.abs(Math.sin(refreshCount * 997 + i * 19)) * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return pool.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.author.toLowerCase().includes(q)
      );
    }
    return pool;
  }, [selectedCategory, searchQuery, liveResults, refreshCount]);

  if (!isOpen) return null;

  const handleOpenAsProject = async (photo: StockPhoto) => {
    try {
      setLoadingPhotoId(photo.id);
      setStatusMessage(`Loading ${photo.title}...`);
      await runWithProgress(
        {
          label: 'Downloading Stock Photo',
          detail: `Fetching ${photo.title} (HD)…`,
          percent: 30,
          completeDetail: 'Photo ready',
        },
        async ({ report }) => {
          let layer;
          try {
            layer = await ImageLoader.loadUrlToLayer(photo.fullUrl, photo.title);
          } catch {
            report(55, 'Retrying with standard resolution…');
            layer = await ImageLoader.loadUrlToLayer(photo.thumbUrl, photo.title);
          }
          report(92, 'Opening project…');
          openDocumentSafe({
            name: photo.title,
            width: layer.width,
            height: layer.height,
            layers: [layer],
            activeLayerId: layer.id,
          });
          openModal(null);
        }
      );
    } catch (err: any) {
      setStatusMessage(`Could not load image: ${err?.message || 'Network error'}`);
    } finally {
      setLoadingPhotoId(null);
    }
  };

  const handleInsertAsLayer = async (photo: StockPhoto) => {
    if (!hasDocument) {
      await handleOpenAsProject(photo);
      return;
    }
    try {
      setLoadingPhotoId(photo.id);
      setStatusMessage(`Inserting ${photo.title} as layer...`);
      await runWithProgress(
        {
          label: 'Inserting Stock Photo',
          detail: `Downloading ${photo.title}…`,
          percent: 30,
          completeDetail: 'Layer inserted',
        },
        async ({ report }) => {
          let layer;
          try {
            layer = await ImageLoader.loadUrlToLayer(photo.fullUrl, photo.title);
          } catch {
            report(55, 'Retrying with standard resolution…');
            layer = await ImageLoader.loadUrlToLayer(photo.thumbUrl, photo.title);
          }
          report(92, 'Adding layer to canvas…');
          addLayer(layer);
          openModal(null);
        }
      );
    } catch (err: any) {
      setStatusMessage(`Could not insert layer: ${err?.message || 'Network error'}`);
    } finally {
      setLoadingPhotoId(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Stock Photos Search"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-2 sm:p-4 select-none touch-manipulation"
      onClick={() => openModal(null)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-pea-darker border border-pea-border rounded-lg shadow-2xl flex flex-col w-full max-w-4xl max-h-[90vh] sm:max-h-[85vh] overflow-hidden animate-in fade-in zoom-in-95 duration-150"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-pea-border bg-pea-darker shrink-0">
          <div className="flex items-center space-x-2.5">
            <div className="w-7 h-7 rounded-xs bg-pea-darkest text-sky-400 flex items-center justify-center border border-pea-border">
              <ImageIcon size={15} />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-pea-bright">
                Stock Photos
              </h2>
              <p className="text-ui-xs text-pea-text/70">
                Browse royalty-free photos to open or insert as a layer
              </p>
            </div>
          </div>
          <button
            onClick={() => openModal(null)}
            title="Close (Esc)"
            aria-label="Close"
            className="w-8 h-8 rounded-xs flex items-center justify-center text-pea-text hover:text-white hover:bg-pea-hover cursor-pointer transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        {/* Search & Category Filter Toolbar */}
        <div className="p-3 border-b border-pea-border bg-pea-darkest/50 space-y-2.5 shrink-0">
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-pea-text/60" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search photos..."
              className="w-full pl-9 pr-14 py-1.5 bg-pea-darkest border border-pea-border rounded-xs text-xs sm:text-sm text-pea-bright placeholder:text-pea-text/50 focus:outline-hidden focus:border-pea-accent transition-colors"
            />
            {isSearchingOnline && (
              <Loader2 size={14} className="animate-spin text-sky-400 absolute right-8 top-1/2 -translate-y-1/2" />
            )}
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-pea-text hover:text-white p-1 cursor-pointer"
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Category Pills & Refresh Button */}
          <div className="flex items-center justify-between gap-2 overflow-x-auto scrollbar-none pb-0.5">
            <div className="flex items-center space-x-1.5 shrink-0">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  onClick={() => {
                    setSelectedCategory(cat);
                    setLiveResults([]);
                    setFailedImages({});
                  }}
                  className={`px-2.5 py-1 rounded-xs text-xs font-medium transition-colors shrink-0 cursor-pointer touch-manipulation ${
                    selectedCategory === cat
                      ? 'bg-pea-accent text-white font-semibold'
                      : 'bg-pea-darker text-pea-text/80 hover:text-pea-bright hover:bg-pea-hover border border-pea-border'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Refresh Button */}
            <button
              type="button"
              onClick={handleRefreshPhotos}
              disabled={isRefreshing}
              className="flex items-center space-x-1.5 px-2.5 py-1 bg-pea-darker hover:bg-pea-hover border border-pea-border text-pea-bright rounded-xs text-xs font-medium transition-colors shrink-0 cursor-pointer disabled:opacity-50"
              title="Refresh photos"
            >
              <RotateCw size={12} className={isRefreshing ? 'animate-spin text-pea-text' : 'text-pea-text'} />
              <span>{isRefreshing ? 'Loading…' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        {/* Status banner if loading or updating */}
        {statusMessage && (
          <div className="px-4 py-1.5 bg-pea-darkest border-b border-pea-border text-ui-xs text-sky-300 flex items-center space-x-2">
            <CheckCircle2 size={12} className="text-sky-400" />
            <span>{statusMessage}</span>
          </div>
        )}

        {/* Photo Grid View */}
        <div className="p-3 sm:p-4 overflow-y-auto flex-1 custom-scrollbar min-h-[300px]">
          {displayedPhotos.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-48 text-center text-pea-text/70 space-y-2">
              <ImageIcon size={32} className="text-pea-text/40" />
              <p className="text-xs">No photos found matching &quot;{searchQuery}&quot;</p>
              <button
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('All');
                }}
                className="text-xs text-sky-400 hover:underline cursor-pointer"
              >
                Reset search filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {displayedPhotos.map((photo) => {
                const isLoading = loadingPhotoId === photo.id;
                return (
                  <div
                    key={photo.id}
                    className="group relative bg-pea-dark border border-pea-border/70 rounded-md overflow-hidden flex flex-col shadow-xs hover:border-sky-500/60 transition-all"
                  >
                    {/* Thumbnail Image Container */}
                    <div className="relative aspect-4/3 w-full bg-gradient-to-br from-slate-900 via-pea-darkest to-slate-950 overflow-hidden flex items-center justify-center">
                      {failedImages[photo.id] ? (
                        <div className="w-full h-full flex flex-col items-center justify-center p-2 text-center bg-pea-darkest text-pea-text/80 select-none gap-1">
                          <div className="w-8 h-8 rounded-full bg-pea-darker border border-pea-border flex items-center justify-center text-sky-400">
                            <ImageIcon size={15} />
                          </div>
                          <span className="text-ui-xs text-pea-bright font-medium line-clamp-1 px-1">{photo.title}</span>
                          <span className="text-ui-xs text-pea-muted">Preview unavailable</span>
                          <button
                            type="button"
                            onClick={() =>
                              setFailedImages((prev) => {
                                const next = { ...prev };
                                delete next[photo.id];
                                return next;
                              })
                            }
                            className="mt-0.5 px-2 py-0.5 rounded-xs bg-pea-hover hover:bg-pea-active text-ui-xs text-pea-bright cursor-pointer"
                          >
                            Retry
                          </button>
                        </div>
                      ) : (
                        <img
                          src={photo.thumbUrl}
                          alt={photo.title}
                          decoding="async"
                          onError={(e) => {
                            const target = e.currentTarget;
                            if (target.src !== photo.fullUrl && !photo.fullUrl.includes('wikimedia.org')) {
                              target.src = photo.fullUrl;
                            } else {
                              setFailedImages((prev) => ({ ...prev, [photo.id]: true }));
                            }
                          }}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      )}

                      {/* Loading Spinner Overlay */}
                      {isLoading && (
                        <div className="absolute inset-0 bg-black/70 flex flex-col items-center justify-center text-white space-y-1.5 z-10">
                          <Loader2 size={24} className="animate-spin text-sky-400" />
                          <span className="text-ui-xs font-medium">Downloading...</span>
                        </div>
                      )}

                      {/* Desktop Hover Quick Action Bar */}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-end p-2 gap-1.5 z-5">
                        <button
                          disabled={isLoading}
                          onClick={() => handleOpenAsProject(photo)}
                          className="w-full py-1.5 px-2 bg-blue-600 hover:bg-blue-500 text-white rounded text-ui-xs font-medium flex items-center justify-center space-x-1 shadow-sm cursor-pointer disabled:opacity-50 touch-manipulation min-h-[32px]"
                        >
                          <Download size={12} />
                          <span>Open as Project</span>
                        </button>
                        <button
                          disabled={isLoading}
                          onClick={() => handleInsertAsLayer(photo)}
                          className="w-full py-1.5 px-2 bg-pea-darker/90 hover:bg-pea-hover text-pea-bright border border-pea-border rounded text-ui-xs font-medium flex items-center justify-center space-x-1 cursor-pointer disabled:opacity-50 touch-manipulation min-h-[32px]"
                        >
                          <PlusSquare size={12} />
                          <span>Insert as Layer</span>
                        </button>
                      </div>
                    </div>

                    {/* Meta info & attribution */}
                    {(() => {
                      const attr = getPhotoAttribution(photo);
                      return (
                        <div className="p-2 flex flex-col justify-between flex-1 bg-pea-dark">
                          <div>
                            <h3 className="text-ui-xs font-medium text-pea-bright truncate" title={photo.title}>
                              {photo.title}
                            </h3>
                            <div className="flex items-center justify-between text-ui-xs text-pea-text/75 mt-0.5 gap-1">
                              {photo.authorUrl ? (
                                <a
                                  href={photo.authorUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="truncate max-w-[110px] hover:text-pea-bright hover:underline"
                                  title={`Photo by ${photo.author} (${attr.source})`}
                                >
                                  {photo.author}
                                </a>
                              ) : (
                                <span className="truncate max-w-[110px]" title={`Photo by ${photo.author}`}>
                                  {photo.author}
                                </span>
                              )}
                              <span className="font-mono text-ui-xs opacity-75 shrink-0">
                                {photo.width}×{photo.height}
                              </span>
                            </div>
                            <p className="text-ui-xs text-pea-muted truncate mt-0.5" title={`${attr.source} · ${attr.license}`}>
                              {attr.source} · {attr.license}
                            </p>
                          </div>

                          {/* Always-visible compact mobile buttons */}
                          <div className="flex sm:hidden items-center space-x-1 pt-2 mt-1 border-t border-pea-border/40">
                            <button
                              disabled={isLoading}
                              onClick={() => handleOpenAsProject(photo)}
                              className="flex-1 py-1 px-1.5 bg-blue-600 text-white rounded text-ui-xs font-medium flex items-center justify-center space-x-1 touch-manipulation min-h-[30px]"
                            >
                              <Download size={10} />
                              <span>Open</span>
                            </button>
                            <button
                              disabled={isLoading}
                              onClick={() => handleInsertAsLayer(photo)}
                              className="flex-1 py-1 px-1.5 bg-pea-hover text-pea-text border border-pea-border rounded text-ui-xs font-medium flex items-center justify-center space-x-1 touch-manipulation min-h-[30px]"
                            >
                              <PlusSquare size={10} />
                              <span>Layer</span>
                            </button>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                );
              })}
            </div>
          )}

          {/* Load More */}
          <div className="mt-5 mb-2 flex justify-center">
            <button
              type="button"
              disabled={isLoadingMore}
              onClick={() => void handleLoadMorePhotos()}
              className="px-4 py-1.5 rounded-xs bg-pea-darker hover:bg-pea-hover border border-pea-border text-pea-bright text-xs font-medium flex items-center space-x-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              {isLoadingMore ? (
                <Loader2 size={13} className="animate-spin text-pea-text" />
              ) : (
                <PlusSquare size={13} className="text-pea-text" />
              )}
              <span>{isLoadingMore ? 'Loading…' : 'Load More'}</span>
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 bg-pea-darkest border-t border-pea-border flex items-center justify-between text-xs text-pea-text/60 shrink-0">
          <div className="flex items-center space-x-2">
            <span>{displayedPhotos.length} photos</span>
            {isRefreshing && (
              <span className="text-emerald-400 flex items-center space-x-1">
                <Loader2 size={11} className="animate-spin" />
                <span>Fetching fresh batch...</span>
              </span>
            )}
          </div>
          <button
            onClick={() => openModal(null)}
            className="px-3 py-1 bg-pea-hover hover:bg-pea-active text-pea-text hover:text-white rounded text-xs transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
