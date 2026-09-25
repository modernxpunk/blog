// @ts-check

import mdx from "@astrojs/mdx";
import sitemap from "@astrojs/sitemap";
import { defineConfig, fontProviders } from "astro/config";

import tailwindcss from "@tailwindcss/vite";

// https://astro.build/config
export default defineConfig({
	site: "https://example.com",
	integrations: [mdx(), sitemap()],

	fonts: [
		{
			provider: fontProviders.google(),
			name: "IBM Plex Sans",
			cssVariable: "--font-ibm-plex-sans",
			fallbacks: ["sans-serif"],
		},
	],

	// fonts: [
	// 	{
	// 		provider: fontProviders.local(),
	// 		name: "IBM Plex Sans",
	// 		cssVariable: "--font-ibm-plex-sans",
	// 		fallbacks: ["sans-serif"],
	// 		options: {
	// 			variants: [
	// 				{
	// 					src: ["./src/assets/fonts/IBM_Plex_Serif/IBMPlexSerif-Regular.ttf"],
	// 					weight: 400,
	// 					style: "normal",
	// 					display: "swap",
	// 				},
	// 				{
	// 					src: ["./src/assets/fonts/IBM_Plex_Serif/IBMPlexSerif-Bold.ttf"],
	// 					weight: 700,
	// 					style: "normal",
	// 					display: "swap",
	// 				},
	// 			],
	// 		},
	// 	},
	// ],

	vite: {
		plugins: [tailwindcss()],
	},
});
