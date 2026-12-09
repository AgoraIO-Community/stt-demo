const { resolveDesktopBranding } = require("./branding.cjs");
const packageJson = require("./package.json");

module.exports = {
	...packageJson.build,
	productName: resolveDesktopBranding().productName,
};
