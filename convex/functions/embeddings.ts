import { ConvexVectorStore } from "@langchain/community/vectorstores/convex";
import { OpenAIEmbeddings } from "@langchain/openai";
import { internalAction } from "../_generated/server";
import { CheerioWebBaseLoader } from "@langchain/community/document_loaders/web/cheerio";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { CacheBackedEmbeddings } from "langchain/embeddings/cache_backed";
import { ConvexKVStore } from "@langchain/community/storage/convex";
import { v } from "convex/values";
import { load } from "cheerio";
import { asyncMap } from "modern-async";
import { internal } from "../_generated/api";

export const fetchAndEmbedSingle = internalAction({
  args: {
    url: v.string(),
  },
  handler: async (ctx, { url }) => {
    const scraper = new CheerioWebBaseLoader(url);
    const splitter = new RecursiveCharacterTextSplitter({
      chunkSize: 100,
      chunkOverlap: 20,
    });

    const scrapedContent = await scraper.load();
    const splittedOutput = await splitter.splitDocuments(scrapedContent);
    console.log("Splitted documents: ", splittedOutput, null, 2);

    const embeddings = new CacheBackedEmbeddings({
      underlyingEmbeddings: new OpenAIEmbeddings(),
      documentEmbeddingStore: new ConvexKVStore({ ctx }),
    });

    await ConvexVectorStore.fromDocuments(splittedOutput, embeddings, { ctx });
  },
});

export const scrapeAndEmbedSite = internalAction({
  args: {
    sitemapUrl: v.string(),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, { sitemapUrl, limit }) => {
    const response = await fetch(sitemapUrl);
    const xml = await response.text();
    const $ = load(xml, { xmlMode: true });
    const urls = $("url > loc")
      .map((_i, elem) => $(elem).text())
      .get()
      .slice(0, limit);
    await asyncMap(urls, (url) =>
      ctx.runAction(internal.functions.embeddings.fetchAndEmbedSingle, { url })
    );
  },
});
