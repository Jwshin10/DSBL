import { hasRude, maskRude, rudeUsername } from '../words';

describe('rude words', () => {
  it.each(['fuck', 'FUCKING', 'fuuuuck', 'sh1t', 'sh!t', 'shit!', 'What a b1tch.', 'unfuckingreal', '아 씨발 진짜', 'ㅅㅂ'])(
    'finds %s', (text) => expect(hasRude(text)).toBe(true),
  );

  it.each([
    'Scunthorpe', 'Niger', 'Shitake Street', 'Siriporn’s café', 'Class of 455', 'Therapist', 'The assassin’s garden',
    'Chinkara park', 'A chink of light', 'Spicy noodles', 'Essex', '시발점', '새끼손가락', '보지 못했다', 'Dick and Fanny', '5417', 'Room 101!', '👋 hello',
  ])('leaves %s alone', (text) => {
    expect(maskRude(text)).toBe(text);
  });

  it('stars out only the word', () => {
    expect(maskRude('Well, shit! It rained.')).toBe('Well, ***** It rained.');
    expect(maskRude('Our bench')).toBe('Our bench');
  });

  it('sees through underscores in usernames', () => {
    expect(rudeUsername('f_u_c_k')).toBe(true);
    expect(rudeUsername('big_shit')).toBe(true);
    expect(rudeUsername('sh1t_99')).toBe(true);
    expect(rudeUsername('sam_1')).toBe(false);
    expect(rudeUsername('siriporn')).toBe(false);
  });
});
