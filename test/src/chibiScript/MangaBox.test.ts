import { expect } from 'chai';
import { $c, ChibiJson } from '../../../src/chibiScript/ChibiGenerator';
import { ChibiConsumer } from '../../../src/chibiScript/ChibiConsumer';
import { chibiRegistrySingleton } from '../../../src/chibiScript/ChibiRegistry';
import { MangaBox } from '../../../src/pages-chibi/implementations/MangaBox/main';
import { urlParam, urlPart, urlStrip } from '../../../src/utils/general';

describe('MangaBox integration', () => {
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const originalUtils = Object.getOwnPropertyDescriptor(globalThis, 'utils');
  const originalJ = Object.getOwnPropertyDescriptor(globalThis, 'j');
  const seriesUrl = 'https://example.test/mangabox/#series?library_id=lib&series_id=series';
  const readerUrl =
    'https://example.test/mangabox/#bookread?library_id=lib&series_id=series&book_id=ten';
  const bookTen = {
    id: 'ten',
    seriesId: 'series',
    seriesTitle: 'Example',
    metadata: { number: '10', title: 'Chapter Ten' },
  };
  let title: string;
  let readerTitle: string;
  let complete: boolean;
  let incognito: boolean;
  let inserted: number;

  function run(script: ChibiJson<any>, url: string) {
    const consumer = new ChibiConsumer(JSON.parse(JSON.stringify(script)));
    consumer.addVariable('url', url);
    return consumer.run();
  }

  function isReady(url: string) {
    const script = MangaBox.lifecycle.overviewIsReady!($c);
    return run(script[0][1] as unknown as ChibiJson<boolean>, url);
  }

  before(() => {
    Object.defineProperty(globalThis, 'utils', {
      configurable: true,
      value: { urlParam, urlPart, urlStrip },
    });
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: {
        querySelector(selector: string) {
          if (selector === '#bookName') return { textContent: readerTitle };
          if (selector === '#seriesHeader .header-title .title') return { textContent: title };
          if (selector === '#readerProgress[style*="width: 100%"]') return complete ? {} : null;
          if (selector === '#readerIncognito.incognito') return incognito ? {} : null;
          return null;
        },
      },
    });
    Object.defineProperty(globalThis, 'j', {
      configurable: true,
      value: {
        $: () => ({
          after: () => {
            inserted += 1;
          },
        }),
        html: (value: string) => value,
      },
    });
  });

  beforeEach(() => {
    chibiRegistrySingleton.clear();
    title = 'Example';
    readerTitle = 'Example Vol.10 (Chapter Ten)';
    complete = false;
    incognito = false;
    inserted = 0;
  });

  after(() => {
    chibiRegistrySingleton.clear();
    if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument);
    else Reflect.deleteProperty(globalThis, 'document');
    if (originalUtils) Object.defineProperty(globalThis, 'utils', originalUtils);
    else Reflect.deleteProperty(globalThis, 'utils');
    if (originalJ) Object.defineProperty(globalThis, 'j', originalJ);
    else Reflect.deleteProperty(globalThis, 'j');
  });

  it('uses the current book rather than an unrelated response and waits for its reader to render', () => {
    chibiRegistrySingleton.set('MangaBox.book.fifteen', {
      ...bookTen,
      id: 'fifteen',
      metadata: { number: '15', title: 'Chapter Fifteen' },
    });
    expect(isReady(readerUrl)).to.not.equal(true);
    chibiRegistrySingleton.set('MangaBox.book.ten', bookTen);
    readerTitle = 'Example Vol.15 (Chapter Fifteen)';
    expect(isReady(readerUrl)).to.not.equal(true);
    readerTitle = 'Example Vol.10 (Chapter Ten)';
    expect(isReady(readerUrl)).to.equal(true);
    expect(run(MangaBox.sync.getEpisode($c), readerUrl)).to.equal(10);
    expect(run(MangaBox.sync.getIdentifier($c), readerUrl)).to.equal('series');
  });

  it('keeps the reader available as an overview and only enables syncing at completion outside incognito', () => {
    chibiRegistrySingleton.set('MangaBox.book.ten', bookTen);
    expect(run(MangaBox.overview!.isOverviewPage($c), readerUrl)).to.equal(true);
    expect(run(MangaBox.sync.isSyncPage($c), readerUrl)).to.equal(false);
    complete = true;
    incognito = true;
    expect(run(MangaBox.sync.isSyncPage($c), readerUrl)).to.equal(false);
    incognito = false;
    expect(run(MangaBox.sync.isSyncPage($c), readerUrl)).to.equal(true);
    expect(run(MangaBox.sync.isSyncPage($c), readerUrl)).to.equal(true);
  });

  it('recognizes a one-page book even when MangaBox cannot calculate a progress percentage', () => {
    chibiRegistrySingleton.set('MangaBox.book.ten', { ...bookTen, media: { pagesCount: 1 } });
    expect(run(MangaBox.sync.isSyncPage($c), readerUrl)).to.equal(true);
    incognito = true;
    expect(run(MangaBox.sync.isSyncPage($c), readerUrl)).to.equal(false);
  });

  it('only injects the chapter/status/score panel on the series page', () => {
    const script = MangaBox.overview!.uiInjection($c);
    const reader = new ChibiConsumer(script);
    reader.addVariable('url', readerUrl);
    reader.addVariable('ui', '<p id="malp"></p>');
    reader.run();
    expect(inserted).to.equal(0);
    expect(MangaBox.sync.uiInjection).to.equal(undefined);

    const series = new ChibiConsumer(script);
    series.addVariable('url', seriesUrl);
    series.addVariable('ui', '<p id="malp"></p>');
    series.run();
    expect(inserted).to.equal(1);
  });

  it('waits for the current series header instead of using stale page content', () => {
    chibiRegistrySingleton.set('MangaBox.series.series', {
      id: 'series',
      metadata: { title: 'Example' },
    });
    title = 'Previous series';
    expect(isReady(seriesUrl)).to.not.equal(true);
    title = 'Example';
    expect(isReady(seriesUrl)).to.equal(true);
    expect(run(MangaBox.overview!.getTitle($c), seriesUrl)).to.equal('Example');
  });

  it('does not reinitialize on page turns or when opening book details in a series', () => {
    const navigationScript = MangaBox.lifecycle.ready($c)[1][1] as unknown as ChibiJson<string>;
    chibiRegistrySingleton.set('MangaBox.book.ten', bookTen);
    expect(run(navigationScript, `${readerUrl}&pg=1`)).to.equal(
      run(navigationScript, `${readerUrl}&pg=9`),
    );
    expect(run(navigationScript, `${seriesUrl}&book_id=ten`)).to.equal(
      run(navigationScript, seriesUrl),
    );
    expect(run(navigationScript, `${readerUrl}&pg=1`)).to.not.equal(
      run(navigationScript, `${readerUrl.replace('book_id=ten', 'book_id=fifteen')}&pg=1`),
    );
    const before = run(navigationScript, readerUrl);
    complete = true;
    expect(run(navigationScript, readerUrl)).to.not.equal(before);
  });

  it('indexes book and series responses with query strings by their response URL', async () => {
    const ready = MangaBox.lifecycle.ready($c);
    const requestScript = ready[0][1] as unknown as ChibiJson<any>;
    await new ChibiConsumer(requestScript)._subroutineAsync(requestScript, {
      url: '/api/v1/books/ten?include=metadata',
      data: bookTen,
    });
    await new ChibiConsumer(requestScript)._subroutineAsync(requestScript, {
      url: '/api/v1/series/series?include=metadata',
      data: { id: 'series', metadata: { title: 'Example' } },
    });
    expect(isReady(readerUrl)).to.equal(true);
    expect(isReady(seriesUrl)).to.equal(true);
  });
});
