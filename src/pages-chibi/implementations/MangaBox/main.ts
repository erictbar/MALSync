import type { ChibiGenerator } from '../../../chibiScript/ChibiGenerator';
import type { ForwardedRequest } from '../../proxies/requestProxy';
import type { PageInterface } from '../../pageInterface';

type BookMetadata = {
  id: string;
  seriesId: string;
  seriesTitle: string;
  metadata: {
    number: string;
    title: string;
  };
  media?: {
    pagesCount: number;
  };
};

type SeriesMetadata = {
  id: string;
  metadata: {
    title: string;
  };
};

function route($c: ChibiGenerator<unknown>) {
  return $c.url().split('#').last();
}

function book($c: ChibiGenerator<unknown>) {
  return $c.getGlobalVariable<BookMetadata>(
    $c.string('MangaBox.book.').concat($c.exec(route).urlParam('book_id').string().run()).run(),
  );
}

function series($c: ChibiGenerator<unknown>) {
  return $c.getGlobalVariable<SeriesMetadata>(
    $c.string('MangaBox.series.').concat($c.exec(route).urlParam('series_id').string().run()).run(),
  );
}

function readerReady($c: ChibiGenerator<unknown>) {
  return $c.and(
    $c
      .fn(
        $c
          .exec(book)
          .ifNotReturn()
          .get('id')
          .equals($c.exec(route).urlParam('book_id').run())
          .run(),
      )
      .boolean()
      .run(),
    $c
      .exec(book)
      .ifNotReturn()
      .get('seriesId')
      .equals($c.exec(route).urlParam('series_id').run())
      .run(),
    $c.exec(book).ifNotReturn().get('seriesTitle').boolean().run(),
    $c
      .fn(
        $c
          .exec(book)
          .get('metadata')
          .ifNotReturn()
          .get('number')
          .ifNotReturn()
          .string()
          .matches('^\\d+(?:\\.\\d+)?$')
          .run(),
      )
      .boolean()
      .run(),
    $c
      .fn(
        $c
          .querySelector('#bookName')
          .ifNotReturn()
          .text()
          .equals(
            $c
              .exec(book)
              .get('seriesTitle')
              .concat(' Vol.')
              .concat($c.exec(book).get('metadata').get('number').string().run())
              .concat(' (')
              .concat($c.exec(book).get('metadata').get('title').string().run())
              .concat(')')
              .run(),
          )
          .run(),
      )
      .boolean()
      .run(),
  );
}

function seriesReady($c: ChibiGenerator<unknown>) {
  return $c.and(
    $c
      .fn(
        $c
          .exec(series)
          .ifNotReturn()
          .get('id')
          .equals($c.exec(route).urlParam('series_id').run())
          .run(),
      )
      .boolean()
      .run(),
    $c
      .fn($c.exec(series).get('metadata').ifNotReturn().get('title').boolean().run())
      .boolean()
      .run(),
    $c
      .fn(
        $c
          .querySelector('#seriesHeader .header-title .title')
          .ifNotReturn()
          .text()
          .trim()
          .equals($c.exec(series).get('metadata').get('title').trim().run())
          .run(),
      )
      .boolean()
      .run(),
  );
}

function readerComplete($c: ChibiGenerator<unknown>) {
  return $c.and(
    $c.exec(route).matches('^bookread(?:\\?|$)').run(),
    $c.exec(readerReady).run(),
    $c
      .or(
        $c.querySelector('#readerProgress[style*="width: 100%"]').boolean().run(),
        $c
          .fn($c.exec(book).get('media').ifNotReturn().get('pagesCount').equals(1).run())
          .boolean()
          .run(),
      )
      .run(),
    $c.querySelector('#readerIncognito.incognito').boolean().not().run(),
  );
}

function handleRequest($c: ChibiGenerator<ForwardedRequest>) {
  return $c
    .setVariable('request')
    .get('url')
    .setVariable('requestUrl')
    .matches('/api/v1/books/[^/?]+(?:\\?.*)?$')
    .ifThen(c =>
      c
        .getVariable<string>('requestUrl')
        .regex('/api/v1/books/([^/?]+)', 1)
        .setVariable('id')
        .getVariable('request')
        .get('data')
        .setGlobalVariable(
          $c.string('MangaBox.book.').concat($c.getVariable<string>('id').run()).run(),
        )
        .return()
        .run(),
    )
    .getVariable<string>('requestUrl')
    .matches('/api/v1/series/[^/?]+(?:\\?.*)?$')
    .ifThen(c =>
      c
        .getVariable<string>('requestUrl')
        .regex('/api/v1/series/([^/?]+)', 1)
        .setVariable('id')
        .getVariable('request')
        .get('data')
        .setGlobalVariable(
          $c.string('MangaBox.series.').concat($c.getVariable<string>('id').run()).run(),
        )
        .run(),
    );
}

export const MangaBox: PageInterface = {
  name: 'MangaBox',
  domain: 'https://komga.org',
  languages: ['Many'],
  type: 'manga',
  urls: { match: [] },
  features: { requestProxy: true, customDomains: true },
  sync: {
    isSyncPage($c) {
      return $c
        .and($c.url().urlPart(3).equals('mangabox').run(), $c.exec(readerComplete).run())
        .run();
    },
    getTitle($c) {
      return $c.exec(book).get('seriesTitle').run();
    },
    getIdentifier($c) {
      return $c.exec(route).urlParam('series_id').ifNotReturn().run();
    },
    getOverviewUrl($c) {
      return $c
        .url()
        .urlStrip()
        .concat('#series?library_id=')
        .concat($c.exec(route).urlParam('library_id').string().run())
        .concat('&series_id=')
        .concat($c.exec(route).urlParam('series_id').string().run())
        .run();
    },
    getEpisode($c) {
      return $c.exec(book).get('metadata').get('number').number().run();
    },
    readerConfig: [
      {
        condition: $c => $c.exec(readerComplete).run(),
        current: $c => $c.number(1).run(),
        total: $c => $c.number(1).run(),
      },
    ],
  },
  overview: {
    isOverviewPage($c) {
      return $c
        .and(
          $c.url().urlPart(3).equals('mangabox').run(),
          $c.exec(route).matches('^(?:series|bookread)(?:\\?|$)').run(),
        )
        .run();
    },
    getTitle($c) {
      return $c
        .if(
          $c.exec(route).matches('^bookread(?:\\?|$)').run(),
          $c.exec(book).get('seriesTitle').run(),
          $c.exec(series).get('metadata').get('title').run(),
        )
        .run();
    },
    getIdentifier($c) {
      return $c.exec(route).urlParam('series_id').ifNotReturn().run();
    },
    getImage($c) {
      return $c
        .querySelector('#seriesHeaderThumbnail')
        .ifNotReturn()
        .getAttribute('src')
        .ifNotReturn()
        .run();
    },
    uiInjection($c) {
      return $c
        .exec(route)
        .matches('^series(?:\\?|$)')
        .ifThen(c => c.querySelector('#seriesHeader .header-title .title').uiAfter().run())
        .run();
    },
  },
  lifecycle: {
    setup($c) {
      return $c.addStyle(require('./style.less?raw').toString()).run();
    },
    ready($c) {
      return $c
        .requestProxy(c => c.exec(handleRequest).run())
        .detectChanges(
          $c
            .exec(route)
            .split('?')
            .first()
            .concat('|')
            .concat($c.exec(route).urlParam('series_id').string().run())
            .concat('|')
            .concat(
              $c
                .if(
                  $c.exec(route).matches('^bookread(?:\\?|$)').run(),
                  $c.exec(route).urlParam('book_id').string().run(),
                  $c.string('').run(),
                )
                .run(),
            )
            .concat('|')
            .concat($c.exec(readerComplete).string().run())
            .run(),
          $c.trigger().run(),
        )
        .domReady()
        .trigger()
        .run();
    },
    syncIsReady($c) {
      return $c.waitUntilTrue($c.exec(readerReady).run()).trigger().run();
    },
    overviewIsReady($c) {
      return $c
        .waitUntilTrue(
          $c
            .if(
              $c.exec(route).matches('^bookread(?:\\?|$)').run(),
              $c.exec(readerReady).run(),
              $c.exec(seriesReady).run(),
            )
            .run(),
        )
        .trigger()
        .run();
    },
  },
};
