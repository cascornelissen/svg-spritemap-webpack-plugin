import path from 'node:path';
import assert from 'node:assert';
import webpack from 'webpack';
import { rimraf } from 'rimraf';
import { afterEach, describe, it } from 'node:test';
import SVGSpritemapPlugin from './index.js'; // eslint-disable-line @onefinity/eslint-config/import-grouping

afterEach(() => {
    rimraf.sync(path.resolve(import.meta.dirname, '../dist/'));
});

describe('Options', () => {
    const options: Partial<webpack.Configuration> = {
        entry: 'data:text/javascript,',
        mode: 'development'
    };

    it('does not generate spritemap when no sprites are found', (context, done) => {
        webpack({
            ...options,
            plugins: [
                new SVGSpritemapPlugin('no-matches/**/*.svg')
            ]
        }, (errors, stats) => {
            assert.strictEqual(errors, null);
            assert.strictEqual(stats?.compilation.emittedAssets.size, 1);

            done();
        });
    });

    it('generates spritemap when sprites are found', (context, done) => {
        webpack({
            ...options,
            plugins: [
                new SVGSpritemapPlugin([
                    'tests/input/svg/single.svg',
                    'tests/input/svg/title-tag.svg'
                ])
            ]
        }, (errors, stats) => {
            assert.strictEqual(errors, null);
            assert.ok(stats?.compilation.emittedAssets.has('spritemap.svg'));

            done();
        });
    });

    it('removes sprite prefix when sprite.prefix option is set to false', (context, done) => {
        webpack({
            ...options,
            plugins: [
                new SVGSpritemapPlugin('tests/input/svg/single.svg', {
                    sprite: {
                        prefix: false
                    }
                })
            ]
        }, (errors, stats) => {
            if (!stats) {
                return;
            }

            stats.compilation.compiler.outputFileSystem?.readFile(path.join(stats.compilation.options.output.path, 'spritemap.svg'), (error, data) => {
                if (error) {
                    throw error;
                }

                assert.match(data?.toString() ?? '', /id="single"/);
                done();
            });
        });
    });

    [{
        filename: 'sprite.scss',
        expected: /'single':\s*"data:/
    }, {
        filename: 'sprite.css',
        expected: /\.single \{ background-image: url\(['"]?data:/
    }, {
        filename: 'sprite.less',
        expected: /@single:\s*['"]?data:/
    }].forEach(({ filename, expected }) => {
        it(`generates ${filename} containing ${expected}`, (context, done) => {
            webpack({
                ...options,
                plugins: [
                    new SVGSpritemapPlugin('tests/input/svg/single.svg', {
                        styles: {
                            filename
                        }
                    })
                ]
            }, (errors, stats) => {
                assert.strictEqual(errors, null);

                stats?.compilation.compiler.outputFileSystem?.readFile(path.join(stats.compilation.options.output.path, filename), (error, data) => {
                    assert.match(data?.toString() ?? '', expected);
                    done();
                });
            });
        });
    });

    it('excludes plugin attributes from generated styles when styles.attributes.keep is enabled', (context, done) => {
        webpack({
            ...options,
            plugins: [
                new SVGSpritemapPlugin('tests/input/svg/single.svg', {
                    styles: {
                        filename: 'sprite.css',
                        attributes: {
                            keep: true
                        }
                    }
                })
            ]
        }, (errors, stats) => {
            assert.strictEqual(errors, null);

            stats?.compilation.compiler.outputFileSystem?.readFile(path.join(stats.compilation.options.output.path, 'sprite.css'), (error, data) => {
                const content = data?.toString() ?? '';

                assert.match(content, /fill='red'/, 'original SVG attributes should be kept');
                assert.doesNotMatch(content, /data-svg-spritemap-webpack-plugin/, 'plugin attributes should be excluded');
                done();
            });
        });
    });

    it('throws on invalid options', () => {
        assert.throws(() => {
            webpack({
                ...options,
                plugins: [
                    new SVGSpritemapPlugin('tests/input/svg/single.svg', {
                        output: {
                            // @ts-expect-error - Invalid options
                            filename: 123
                        }
                    })
                ]
            });
        });
    });

    it('adds the svg4everybody helper to each entry', (context, done) => {
        webpack({
            ...options,
            entry: {
                a: 'data:text/javascript,',
                b: 'data:text/javascript,'
            },
            plugins: [
                new SVGSpritemapPlugin('tests/input/svg/single.svg', {
                    output: {
                        svg4everybody: true
                    }
                })
            ]
        }, (errors, stats) => {
            assert.strictEqual(errors, null);
            stats?.compilation.entries.forEach((entry) => {
                assert.match(entry.dependencies.at(1)?.getResourceIdentifier() ?? '', /data:text\/javascript,.*svg4everybody/);
            });

            done();
        });
    });

    it('adds spritemap to named chunk', (context, done) => {
        webpack({
            ...options,
            plugins: [
                new SVGSpritemapPlugin('tests/input/svg/single.svg', {
                    output: {
                        chunk: {
                            name: 'icons'
                        }
                    },
                    sprite: {
                        prefix: false
                    }
                })
            ]
        }, (errors, stats) => {
            assert.strictEqual(errors, null);
            assert.ok(stats?.compilation.namedChunks.get('icons')?.files.has('spritemap.svg'), 'spritemap.svg should be in icons chunk');

            done();
        });
    });

    it('reuses existing chunk instead of creating duplicates', (context, done) => {
        webpack({
            ...options,
            plugins: [{
                apply(compiler: webpack.Compiler) {
                    compiler.hooks.thisCompilation.tap('TestPlugin', (compilation) => {
                        compilation.hooks.processAssets.tap({
                            name: 'TestPlugin',
                            stage: webpack.Compilation.PROCESS_ASSETS_STAGE_ADDITIONAL
                        }, () => {
                            compilation.addChunk('icons');
                        });
                    });
                }
            }, new SVGSpritemapPlugin('tests/input/svg/single.svg', {
                output: {
                    chunk: {
                        name: 'icons'
                    }
                }
            })]
        }, (errors, stats) => {
            assert.strictEqual(errors, null);
            assert.ok(stats?.compilation.namedChunks.get('icons')?.files.has('spritemap.svg'), 'spritemap.svg should be in icons chunk');

            done();
        });
    });
});
