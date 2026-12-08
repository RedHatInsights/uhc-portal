const path = require('path');
const webpack = require('webpack');
const { BundleAnalyzerPlugin } = require('webpack-bundle-analyzer');
const ForkTsCheckerWebpackPlugin = require('fork-ts-checker-webpack-plugin');
const MonacoWebpackPlugin = require('monaco-editor-webpack-plugin');
const { insights } = require('./package.json');

const name = insights.appname;
let bundleAnalyzer = null;
if (process.env.BUNDLE_ANALYZER) {
  bundleAnalyzer = new BundleAnalyzerPlugin({
    analyzerMode: 'static',
    reportFilename: 'report.html',
    openAnalyzer: false,
  });
}

module.exports = {
  appUrl: `/${name}`,
  appEntry: path.resolve(__dirname, 'src/bootstrap.ts'),
  chromePort: process.env.FEC_CHROME_PORT ?? 9990,
  hotReload: process.env.HOT === 'true',
  stripAllPfStyles: process.env.NODE_ENV !== 'production',
  debug: true,
  devtool: process.env.NODE_ENV !== 'production' ? 'cheap-module-source-map' : 'source-map',
  useProxy: process.env.MODE !== 'prod',
  proxyVerbose: process.env.LOGGING !== 'quiet',
  interceptChromeConfig: false,
  customProxy: [
    {
      context: ['/mockdata'],
      pathRewrite: { '^/mockdata': '' },
      target: 'http://[::1]:8010',
    },
  ],
  routes: {
    '/mockdata': {
      host: 'http://localhost:8010',
    },
    ...(process.env.SEAPLANE_API_GATEWAY_URL
      ? {
          '/prod/sso/*': {
            host: process.env.SEAPLANE_API_GATEWAY_URL,
          },
        }
      : {}),
  },
  plugins: [
    new ForkTsCheckerWebpackPlugin(),
    new webpack.DefinePlugin({
      APP_DEVMODE: process.env.NODE_ENV !== 'production',
      APP_SENTRY_RELEASE_VERSION: JSON.stringify(process.env.SENTRY_VERSION),
      APP_DEV_SERVER: process.env.NODE_ENV !== 'production',
      'process.env.SEAPLANE_API_URL': JSON.stringify(process.env.SEAPLANE_API_URL || ''),
      'process.env.SEAPLANE_CALLER_ARN': JSON.stringify(process.env.SEAPLANE_CALLER_ARN || ''),
    }),
    bundleAnalyzer,
    new MonacoWebpackPlugin({
      languages: ['yaml'],
      customLanguages: [
        {
          label: 'yaml',
          entry: 'monaco-yaml',
          worker: {
            id: 'monaco-yaml/yamlWorker',
            entry: 'monaco-yaml/yaml.worker',
          },
        },
      ],
    }),
  ].filter(Boolean),
  resolve: {
    modules: [path.resolve(__dirname, 'src'), 'node_modules'],
    alias: {
      '~': path.resolve(__dirname, 'src/'),
    },
  },
  moduleFederation: {
    exclude: ['react-redux', 'react-router-dom'],
    shared: [
      {
        'react-router-dom': {
          singleton: true,
          import: false,
          version: '^6.2.0',
        },
      },
    ],
    exposes: {
      './RootApp': path.resolve(__dirname, 'src/chrome-main.tsx'),
      './DrawerPanel': path.resolve(__dirname, 'src/components/overview/components/common/DrawerPanel.tsx'),
      './OpenShiftWidget': path.resolve(
        __dirname,
        './src/components/Widgets/openshift-widget.tsx'
      ),
      './OpenShiftAiWidget': path.resolve(
        __dirname,
        './src/components/Widgets/openshift-ai-widget.tsx'
      ),
    },
  },
};
