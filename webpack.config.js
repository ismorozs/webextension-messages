const MinimizerPlugin = require("minimizer-webpack-plugin");

module.exports = (env) => {
  const options = {
    entry: "./src/index.ts",
    output: {
      filename: "webextension-messages.js",
      library: "WebextensionMessages",
      libraryTarget: "umd",
      libraryExport: "default",
      globalObject: "this",
    },
    mode: "development",
    watch: true,

    stats: {
      colors: true,
    },

    devtool: false,

    module: {
      rules: [
        {
          test: /\.(ts|tsx)$/i,
          loader: "ts-loader",
          exclude: /node_modules|\.d\.ts$/,
        },
        {
          test: /\.d\.ts$/,
          loader: "ignore-loader",
        },
      ],
    },

    resolve: {
      extensions: [".ts", ".js", ".d.ts"],
    }
  };

  if (env.production) {
    options.optimization = {
      minimize: true,
      minimizer: [new MinimizerPlugin()],
    };
    options.output.filename = "webextension-messages.min.js";
  }

  return options;
};
