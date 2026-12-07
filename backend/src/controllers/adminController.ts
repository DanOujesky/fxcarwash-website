import { Request, Response } from "express";
import { prisma } from "../config/db.js";
import { logger } from "../utils/logger.js";
import { logAudit } from "../utils/audit.js";
import multer from "multer";
import {
  processImageToWebp,
  deleteUploadedImages,
  diffRemovedImages,
} from "../utils/uploads.js";

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
const MAX_UPLOAD_COUNT = 10;

const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: MAX_UPLOAD_COUNT },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith("image/")) cb(null, true);
    else cb(new Error("Pouze obrázky"));
  },
}).array("images", MAX_UPLOAD_COUNT);

export const uploadImages = (req: Request, res: Response) => {
  uploadMiddleware(req, res, async (err) => {
    if (err) return res.status(400).json({ error: err.message });
    const files = (req.files as Express.Multer.File[]) ?? [];
    if (files.length === 0) return res.json({ urls: [] });

    try {
      const urls: string[] = [];
      for (const file of files) {
        const filename = await processImageToWebp(file.buffer);
        urls.push(filename);
      }
      return res.json({ urls });
    } catch (error) {
      logger.error({ error }, "uploadImages: konverze do WebP selhala");
      return res.status(400).json({ error: "Obrázek nelze zpracovat" });
    }
  });
};

function sanitizeImageList(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  return input.filter((s): s is string => typeof s === "string" && s.length > 0 && s.length < 512);
}

const LEGACY_NEWS = [
  {
    title: "Slavnostní otevření mycího centra v sobotu 18.4.2026 od 10 hodin",
    text: "Přijeďte se k nám podívat, klobásy z grilu a nápoje zdarma pro všechny zákazníky do vyčerpání zásob. Rádi se s vámi setkáme osobně. Těšíme se na vás!",
    images: ["/images/IMG_3217.jpg", "/images/IMG_3167.jpg", "/images/IMG_3250.jpg", "/images/IMG_3184.jpg", "/images/IMG_3174.jpg"],
  },
  {
    title: "Online nákup a dobití fx karet",
    text: "Již brzy pro vás spustíme možnost nakoupit si online zvýhodněné věrnostní fx karty.",
    images: ["/images/IMG_3217.jpg", "/images/IMG_3167.jpg", "/images/IMG_3250.jpg", "/images/IMG_3184.jpg", "/images/IMG_3174.jpg"],
  },
  {
    title: "Máme otevřeno!",
    text: "Po týdnu zkušebního provozu máme otevřeno pro všechny zákazníky nonstop. Můžete u nás platit v hotovosti i platební kartou. Mycí centrum je vybaveno měničkou peněz. K dispozici je výkonný vysavač a možnost doplnění nemrznoucí směsi do ostřikovačů ( -20 °C).",
    images: ["/images/IMG_3217.jpg", "/images/IMG_3167.jpg", "/images/IMG_3250.jpg", "/images/IMG_3184.jpg", "/images/IMG_3174.jpg"],
  },
  {
    title: "Otevření se blíží",
    text: "Už finišujeme, ladíme poslední detaily a testujeme kvalitu mytí pro 100% spokojenost našich budoucích zákazníků. Předběžný termín otevření mycího centra je 17.12.2025.",
    images: ["/images/Image-10.jpg", "/images/Image-12.jpg", "/images/Image-16.jpg", "/images/Image-13.jpg", "/images/Image-15.jpg"],
  },
  {
    title: "Práce finišují. Plán dokončení: prosinec 2025",
    text: "Vše běží dle plánu a v prosinci 2025 bychom měli mít kompletně hotovo. Čeká nás dodávka samotné konstrukce mycího centra a její napojení na sítě. Finalizujeme také úpravy okolí, které bychom Vám rádi zpříjemnili. O termínu otevření Vás budeme brzy informovat.",
    images: ["/images/IMG_2523.jpg", "/images/image_3.jpg", "/images/image_1.jpg", "/images/image_2.jpg", "/images/image_5.jpg"],
  },
  {
    title: "Zahájení výstavby mycího centra",
    text: "Projekt výstavby mycího centra v Horní Bříze začal v průběhu roku 2024, kdy jsme se intenzivně věnovali výběru kvalitního a spolehlivého partnera pro realizaci výstavby. Tímto partnerem se pro nás stala společnost MY WASH Technology s.r.o. Stavební práce přímo na místě začaly v létě 2025 a již koncem srpna se podařilo dokončit a kompletně připravit základy. Už to pro Vás chystáme!",
    images: ["/images/car-news-image-2.jpg", "/images/car-news-image-1.jpg"],
  },
];

export const seedLegacyNews = async (req: Request, res: Response) => {
  try {
    const creatorId = req.user?.id;
    if (!creatorId) return res.status(401).json({ error: "Unauthorized" });

    const legacyTitles = new Set(LEGACY_NEWS.map((n) => n.title));

    const existing = await prisma.news.findMany({
      select: { id: true, title: true, images: true },
    });

    if (existing.length > 0) {
      let fixed = 0;
      for (const item of existing) {
        if (!legacyTitles.has(item.title)) continue;
        const hasWrongPaths = item.images.some((img) => !img.startsWith("/") && !img.startsWith("http"));
        if (hasWrongPaths) {
          const fixedImages = item.images.map((img) =>
            !img.startsWith("/") && !img.startsWith("http") ? `/images/${img}` : img,
          );
          await prisma.news.update({
            where: { id: item.id },
            data: { images: fixedImages },
          });
          fixed++;
        }
      }
      return res.json({ skipped: true, message: "DB již obsahuje novinky", fixed });
    }

    for (const item of LEGACY_NEWS) {
      await prisma.news.create({
        data: {
          title: item.title,
          text: item.text,
          images: item.images,
          creatorId,
        },
      });
    }
    return res.json({ imported: LEGACY_NEWS.length });
  } catch (error) {
    logger.error({ error }, "seedLegacyNews error");
    return res.status(500).json({ error: "Chyba serveru" });
  }
};


function parsePublishing(body: any) {
  const isDraft = body?.isDraft === true;
  const publishAt = body?.publishAt ? new Date(body.publishAt) : null;
  if (publishAt && isNaN(+publishAt)) throw new Error("Neplatné datum zveřejnění");
  return { isDraft, publishAt };
}

export const getNews = async (req: Request, res: Response) => {
  try {
    const news = await prisma.news.findMany({
      orderBy: { createdAt: "desc" },
      select: { id: true, title: true, text: true, images: true, createdAt: true, isDraft: true, publishAt: true },
    });
    const mapped = news.map((n) => ({
      id: n.id,
      title: n.title,
      text: n.text,
      image: n.images,
      createdAt: n.createdAt,
      isDraft: n.isDraft,
      publishAt: n.publishAt,
    }));
    return res.json(mapped);
  } catch (error) {
    logger.error({ error }, "getNews error");
    return res.status(500).json({ error: "Chyba serveru" });
  }
};

export const createNews = async (req: Request, res: Response) => {
  try {
    const { title, text, images } = req.body as { title: unknown; text: unknown; images: unknown };
    const titleStr = typeof title === "string" ? title.trim() : "";
    const textStr = typeof text === "string" ? text.trim() : "";
    if (!titleStr || !textStr) {
      return res.status(400).json({ error: "Název a text jsou povinné" });
    }
    const creatorId = req.user?.id;
    if (!creatorId) return res.status(401).json({ error: "Unauthorized" });

    const cleanImages = sanitizeImageList(images);
    const publishing = parsePublishing(req.body);
    const news = await prisma.news.create({
      data: {
        title: titleStr,
        text: textStr,
        images: cleanImages,
        creatorId,
        ...publishing,
        ...(publishing.publishAt ? { createdAt: publishing.publishAt } : {}),
      },
    });
    await logAudit(req, "news.create", "news", news.id, { title: titleStr, ...publishing });
    return res.json({ success: true, id: news.id });
  } catch (error) {
    logger.error({ error }, "createNews error");
    if ((error as Error)?.message?.startsWith("Neplatné")) return res.status(400).json({ error: (error as Error).message });
    return res.status(500).json({ error: "Chyba serveru" });
  }
};

export const updateNews = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { title, text, images } = req.body as { title: unknown; text: unknown; images: unknown };
    const titleStr = typeof title === "string" ? title.trim() : "";
    const textStr = typeof text === "string" ? text.trim() : "";
    if (!titleStr || !textStr) {
      return res.status(400).json({ error: "Název a text jsou povinné" });
    }

    const existing = await prisma.news.findUnique({
      where: { id: String(id) },
      select: { images: true },
    });
    if (!existing) return res.status(404).json({ error: "Novinka nenalezena" });

    const nextImages = sanitizeImageList(images);
    const removed = diffRemovedImages(existing.images, nextImages);

    const publishing = parsePublishing(req.body);
    await prisma.news.update({
      where: { id: String(id) },
      data: {
        title: titleStr,
        text: textStr,
        images: nextImages,
        ...publishing,
        ...(publishing.publishAt ? { createdAt: publishing.publishAt } : {}),
      },
    });
    await logAudit(req, "news.update", "news", String(id), { title: titleStr, ...publishing });

    if (removed.length > 0) {
      deleteUploadedImages(removed).catch((err) =>
        logger.warn({ err, removed }, "updateNews: úklid starých souborů selhal"),
      );
    }

    return res.json({ success: true });
  } catch (error) {
    logger.error({ error }, "updateNews error");
    return res.status(500).json({ error: "Chyba serveru" });
  }
};

export const deleteNews = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const existing = await prisma.news.findUnique({
      where: { id: String(id) },
      select: { images: true },
    });
    if (!existing) return res.status(404).json({ error: "Novinka nenalezena" });

    const images = existing.images;
    await prisma.news.delete({ where: { id: String(id) } });
    await logAudit(req, "news.delete", "news", String(id));

    if (images.length > 0) {
      deleteUploadedImages(images).catch((err) =>
        logger.warn({ err, images }, "deleteNews: úklid souborů selhal"),
      );
    }

    return res.json({ success: true });
  } catch (error) {
    logger.error({ error }, "deleteNews error");
    return res.status(500).json({ error: "Chyba serveru" });
  }
};

