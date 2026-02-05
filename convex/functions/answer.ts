import { v } from "convex/values";
import { internalAction } from "../_generated/server";
import { ConvexVectorStore } from "@langchain/community/vectorstores/convex";
import { ChatOpenAI, OpenAIEmbeddings } from "@langchain/openai";
import { ConvexChatMessageHistory } from "@langchain/community/stores/message/convex";
import { BufferMemory } from "langchain/memory";
import { createRetrievalChain } from "langchain/chains/retrieval";
import { createStuffDocumentsChain } from "langchain/chains/combine_documents";
import { ChatPromptTemplate } from "@langchain/core/prompts";

export const answer = internalAction({
  args: {
    sessionId: v.string(),
    message: v.string(),
  },
  handler: async (ctx, { sessionId, message }) => {
    const vectorStore = new ConvexVectorStore(new OpenAIEmbeddings(), { ctx });

    const model = new ChatOpenAI({ model: "gpt-3.5-turbo" });
    const memory = new BufferMemory({
      chatHistory: new ConvexChatMessageHistory({ sessionId, ctx }),
      memoryKey: "chat_history",
      outputKey: "text",
      returnMessages: true,
    });
    const messages = await memory.chatHistory.getMessages();

    const prompt = ChatPromptTemplate.fromTemplate(`
  Answer the user's question based on the below context:
  {context}
  Question: {input}
  `);

    const chain = await createStuffDocumentsChain({
      llm: model,
      prompt,
    });

    const retrievalChain = await createRetrievalChain({
      retriever: vectorStore.asRetriever(),
      combineDocsChain: chain,
    });

    const result = await retrievalChain.invoke({
      input: message,
      chat_history: messages,
    });

    // Manually add messages to avoid response_metadata issue
    await memory.chatHistory.addUserMessage(message);
    await memory.chatHistory.addAIChatMessage(result.answer);

    console.log("result: ", result);
  },
});
