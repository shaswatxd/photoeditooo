import { describe, it, expect } from 'vitest';
import { normalizeUrlInput, detectUrlPlatform, extractKeywordsFromUrl } from '../../src/core/io/urlInput';

describe('URL input normalization', () => {
  it('keeps fully qualified https URLs untouched', () => {
    expect(normalizeUrlInput('https://images.pexels.com/a.jpg')).toBe('https://images.pexels.com/a.jpg');
  });

  it('trims surrounding whitespace', () => {
    expect(normalizeUrlInput('  https://a.com/b.png  ')).toBe('https://a.com/b.png');
  });

  it('adds https to a bare host', () => {
    expect(normalizeUrlInput('example.com/cat.jpg')).toBe('https://example.com/cat.jpg');
    expect(normalizeUrlInput('i.imgur.com/abc.png')).toBe('https://i.imgur.com/abc.png');
  });

  it('promotes protocol-relative URLs', () => {
    expect(normalizeUrlInput('//cdn.example.com/a.png')).toBe('https://cdn.example.com/a.png');
  });

  it('keeps data and blob URLs', () => {
    expect(normalizeUrlInput('data:image/png;base64,AAAA')).toBe('data:image/png;base64,AAAA');
    expect(normalizeUrlInput('blob:https://app.local/123')).toBe('blob:https://app.local/123');
  });

  it('rejects unsupported or ambiguous input', () => {
    expect(normalizeUrlInput('')).toBeNull();
    expect(normalizeUrlInput('   ')).toBeNull();
    expect(normalizeUrlInput('javascript:alert(1)')).toBeNull();
    expect(normalizeUrlInput('ftp://example.com/a.png')).toBeNull();
    expect(normalizeUrlInput('not a url')).toBeNull();
    expect(normalizeUrlInput('data:text/html;base64,AAAA')).toBeNull();
  });
});

describe('Smart Photo Host URL Unwrapping', () => {
  it('unwraps Pexels photo page URLs to high-res direct CDN links', () => {
    const slugUrl = 'https://www.pexels.com/photo/a-scenic-view-of-a-mountain-lake-414612/';
    expect(normalizeUrlInput(slugUrl)).toBe(
      'https://images.pexels.com/photos/414612/pexels-photo-414612.jpeg?auto=compress&cs=tinysrgb&w=2560'
    );

    const shortUrl = 'https://www.pexels.com/photo/414612';
    expect(normalizeUrlInput(shortUrl)).toBe(
      'https://images.pexels.com/photos/414612/pexels-photo-414612.jpeg?auto=compress&cs=tinysrgb&w=2560'
    );
  });

  it('unwraps Unsplash photo page URLs to direct CDN links', () => {
    const pageUrl = 'https://unsplash.com/photos/1506744038136-46273834b3fb';
    expect(normalizeUrlInput(pageUrl)).toBe(
      'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=2560&q=85'
    );

    const slugUrl = 'https://unsplash.com/photos/mountain-lake-1506744038136-46273834b3fb';
    expect(normalizeUrlInput(slugUrl)).toBe(
      'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=2560&q=85'
    );
  });

  it('unwraps Wikimedia Commons and Wikipedia File pages to Special:FilePath', () => {
    const commonsUrl = 'https://commons.wikimedia.org/wiki/File:Albert_Einstein_Head.jpg';
    expect(normalizeUrlInput(commonsUrl)).toBe(
      'https://commons.wikimedia.org/wiki/Special:FilePath/Albert_Einstein_Head.jpg'
    );

    const wikiUrl = 'https://en.wikipedia.org/wiki/File:Sunset_over_lake.png';
    expect(normalizeUrlInput(wikiUrl)).toBe(
      'https://commons.wikimedia.org/wiki/Special:FilePath/Sunset_over_lake.png'
    );
  });

  it('unwraps Imgur gallery and page URLs to direct image files', () => {
    expect(normalizeUrlInput('https://imgur.com/gallery/a8cdef')).toBe('https://i.imgur.com/a8cdef.jpg');
    expect(normalizeUrlInput('https://imgur.com/a8cdef')).toBe('https://i.imgur.com/a8cdef.jpg');
  });

  it('unwraps GitHub repository blob image links to raw content', () => {
    const ghUrl = 'https://github.com/facebook/react/blob/main/fixtures/dom/public/image.png';
    expect(normalizeUrlInput(ghUrl)).toBe(
      'https://raw.githubusercontent.com/facebook/react/main/fixtures/dom/public/image.png'
    );
  });

  it('unwraps Google Drive share links to direct view export', () => {
    const driveUrl = 'https://drive.google.com/file/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs/view?usp=sharing';
    expect(normalizeUrlInput(driveUrl)).toBe(
      'https://drive.google.com/uc?export=view&id=1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs'
    );
  });

  it('unwraps Dropbox share links with raw=1', () => {
    const dbUrl = 'https://www.dropbox.com/s/abcdef123456/photo.jpg?dl=0';
    expect(normalizeUrlInput(dbUrl)).toBe('https://www.dropbox.com/s/abcdef123456/photo.jpg?raw=1');
  });

  it('unwraps search engine image result query parameters', () => {
    const googleUrl = 'https://www.google.com/imgres?imgurl=https%3A%2F%2Fexample.com%2Fsample.png&imgrefurl=https%3A%2F%2Fsite.com';
    expect(normalizeUrlInput(googleUrl)).toBe('https://example.com/sample.png');

    const bingUrl = 'https://www.bing.com/images/search?mediaurl=https%3A%2F%2Fexample.com%2Fphoto.jpg';
    expect(normalizeUrlInput(bingUrl)).toBe('https://example.com/photo.jpg');
  });

  it('upgrades Pinterest thumbnails, Twitter media, and Discord attachments to high-res', () => {
    expect(normalizeUrlInput('https://i.pinimg.com/564x/ab/cd/ef/abcdef.jpg')).toBe(
      'https://i.pinimg.com/originals/ab/cd/ef/abcdef.jpg'
    );
    expect(normalizeUrlInput('https://pbs.twimg.com/media/AbcDef123')).toBe(
      'https://pbs.twimg.com/media/AbcDef123?format=jpg&name=large'
    );
    expect(normalizeUrlInput('https://media.discordapp.net/attachments/1/2/pic.png?width=400&height=300')).toBe(
      'https://cdn.discordapp.com/attachments/1/2/pic.png'
    );
  });
});

describe('Platform Detection for UI Feedback', () => {
  it('correctly identifies Pexels photos', () => {
    const info = detectUrlPlatform('https://www.pexels.com/photo/12345');
    expect(info?.platform).toBe('pexels');
    expect(info?.isDirectImage).toBe(true);
  });

  it('correctly identifies Unsplash direct and page URLs', () => {
    const direct = detectUrlPlatform('https://images.unsplash.com/photo-1506744038136-46273834b3fb');
    expect(direct?.platform).toBe('unsplash');
    expect(direct?.isDirectImage).toBe(true);

    const webpage = detectUrlPlatform('https://unsplash.com/photos/a-computer-generated-image-of-a-sun-art-12345');
    expect(webpage?.platform).toBe('unsplash');
    expect(webpage?.isDirectImage).toBe(false);
  });

  it('extracts search keywords from photo webpage slugs', () => {
    expect(
      extractKeywordsFromUrl('https://unsplash.com/photos/a-computer-generated-image-of-a-sun-art-k7e-52w9')
    ).toBe('computer generated sun');

    expect(
      extractKeywordsFromUrl('https://unsplash.com/photos/silhouette-of-mountains-under-cloudy-sky')
    ).toBe('silhouette mountains cloudy');
  });

  it('correctly identifies Wikimedia Commons', () => {
    const info = detectUrlPlatform('https://commons.wikimedia.org/wiki/File:Art.jpg');
    expect(info?.platform).toBe('wikimedia');
    expect(info?.isDirectImage).toBe(true);
  });

  it('correctly identifies GitHub assets', () => {
    const info = detectUrlPlatform('https://github.com/user/repo/blob/main/img.png');
    expect(info?.platform).toBe('github');
    expect(info?.isDirectImage).toBe(true);
  });
});
