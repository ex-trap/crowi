import Crowi from 'server/crowi'
import { ROOT_DIR } from 'server/test/setup'
import Searcher from 'server/service/search'

describe('Search client', () => {
  const crowi = new Crowi(ROOT_DIR, process.env)
  const searcherUri = 'http://127.0.0.1:19200/crowi'
  const searcher = new Searcher(crowi, searcherUri)

  describe('Search.parseUri', () => {
    test('should return node and indexName', () => {
      let res

      res = searcher.parseUri('http://127.0.0.1:19200/crowi')
      expect(res.node).toBe('http://127.0.0.1:19200')
      expect(res.indexName).toBe('crowi')

      res = searcher.parseUri('https://user:pass@example.com:9200/crowi_search')
      expect(res.node).toBe('https://user:pass@example.com:9200')
      expect(res.indexName).toBe('crowi_search')

      res = searcher.parseUri('http://127.0.0.1:19200')
      expect(res.node).toBe('http://127.0.0.1:19200')
      expect(res.indexName).toBe('crowi')

      // format of docker
      res = searcher.parseUri('http://elasticsearch:9200/')
      expect(res.node).toBe('http://elasticsearch:9200')
      expect(res.indexName).toBe('crowi')
    })
  })

  describe('Search ES version handling', () => {
    const page = { _id: 'pageid' }

    afterEach(() => {
      searcher.esVersion = 'unknown'
    })

    test.each([
      ['6.8.0', false, 'pages'],
      ['7.10.2', true, '_doc'],
      ['8.17.10', true, null],
      ['unknown', false, 'pages'],
    ])('ES %s', (version, es7OrLater, type) => {
      searcher.esVersion = version
      expect(searcher.isES7OrLater()).toBe(es7OrLater)
      expect(searcher.getType()).toBe(type)

      const body: any[] = []
      searcher.prepareBodyForDelete(body, page)
      const expected: Record<string, string> = { _index: 'crowi-current', _id: 'pageid' }
      if (type !== null) {
        expected._type = type
      }
      expect(body).toEqual([{ delete: expected }])
    })
  })

  describe('Search.requireMappingFile', () => {
    afterEach(() => {
      searcher.esVersion = 'unknown'
      searcher.esPluginNames = []
    })

    const usesAnalyzer = (mapping, analyzer: string) => JSON.stringify(mapping).includes(`"analyzer":"${analyzer}"`)

    test.each([
      ['8.17.10', ['analysis-sudachi'], 'sudachi_analyzer'],
      ['7.10.2', ['analysis-sudachi'], 'sudachi_analyzer'],
      ['7.10.2', ['analysis-kuromoji'], 'kuromoji'],
      ['6.8.0', ['analysis-sudachi'], 'sudachi_analyzer'],
    ])('ES %s with %j uses %s', (version, plugins, analyzer) => {
      searcher.esVersion = version
      searcher.esPluginNames = plugins
      expect(usesAnalyzer(searcher.requireMappingFile(), analyzer)).toBe(true)
    })

    test('should use plain mapping without analysis plugins', () => {
      searcher.esVersion = '8.17.10'
      const mapping = searcher.requireMappingFile()
      expect(usesAnalyzer(mapping, 'sudachi_analyzer')).toBe(false)
      expect(usesAnalyzer(mapping, 'kuromoji')).toBe(false)
    })

    test('should use split_mode for sudachi on ES 8', () => {
      searcher.esVersion = '8.17.10'
      searcher.esPluginNames = ['analysis-sudachi']
      const { tokenizer } = searcher.requireMappingFile().settings.analysis
      expect(tokenizer.sudachi_tokenizer).toEqual({ type: 'sudachi_tokenizer', split_mode: 'C' })
    })
  })

  describe('Search.parseUri error on not start with http', () => {
    test('should throw error', () => {
      expect(() => searcher.parseUri('elasticsearch:9200/')).toThrow(/URL for Elasticsearch should starts with http/)
    })
  })
})
