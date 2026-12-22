type DatingPushKind = "like" | "nearby" | "match";

type Copy = { title: string; body: string };

const COPY: Record<string, Record<DatingPushKind, Copy>> = {
  en: {
    like: { title: "Someone likes you", body: "Open Dating to discover who." },
    nearby: {
      title: "Someone nearby is using Met",
      body: "Open Dating to discover people nearby.",
    },
    match: {
      title: "It's a match!",
      body: "You both liked each other. Start chatting on Met.",
    },
  },
  es: {
    like: { title: "Le gustas a alguien", body: "Abre Citas para descubrir quién." },
    nearby: {
      title: "Alguien cercano usa Met",
      body: "Abre Citas para descubrir personas cercanas.",
    },
    match: {
      title: "¡Hicieron match!",
      body: "Se gustaron mutuamente. Empiecen a chatear en Met.",
    },
  },
  fr: {
    like: { title: "Quelqu'un vous aime bien", body: "Ouvrez Rencontres pour découvrir qui." },
    nearby: {
      title: "Quelqu'un près de vous utilise Met",
      body: "Ouvrez Rencontres pour découvrir les personnes à proximité.",
    },
    match: {
      title: "C'est un match !",
      body: "Vous vous êtes plu tous les deux. Commencez à discuter sur Met.",
    },
  },
  pt: {
    like: { title: "Alguém curtiu você", body: "Abra Encontros para descobrir quem." },
    nearby: {
      title: "Alguém por perto está usando o Met",
      body: "Abra Encontros para descobrir pessoas por perto.",
    },
    match: {
      title: "Deu match!",
      body: "Vocês curtiram um ao outro. Comecem a conversar no Met.",
    },
  },
  nl: {
    like: { title: "Iemand vindt je leuk", body: "Open Dating om te ontdekken wie." },
    nearby: {
      title: "Iemand in de buurt gebruikt Met",
      body: "Open Dating om mensen in de buurt te ontdekken.",
    },
    match: {
      title: "Jullie hebben een match!",
      body: "Jullie vinden elkaar leuk. Begin een gesprek op Met.",
    },
  },
  ru: {
    like: { title: "Вы кому-то нравитесь", body: "Откройте «Знакомства», чтобы узнать кому." },
    nearby: {
      title: "Кто-то рядом пользуется Met",
      body: "Откройте «Знакомства», чтобы найти людей поблизости.",
    },
    match: {
      title: "У вас взаимная симпатия!",
      body: "Вы понравились друг другу. Начните общаться в Met.",
    },
  },
  vi: {
    like: { title: "Có người thích bạn", body: "Mở Hẹn hò để khám phá người đó." },
    nearby: {
      title: "Có người ở gần đang dùng Met",
      body: "Mở Hẹn hò để khám phá mọi người ở gần bạn.",
    },
    match: {
      title: "Hai bạn đã thích nhau!",
      body: "Cả hai đều thích nhau. Bắt đầu trò chuyện trên Met.",
    },
  },
  zh: {
    like: { title: "有人喜欢你", body: "打开约会，看看是谁。" },
    nearby: {
      title: "附近有人正在使用 Met",
      body: "打开约会，发现附近的人。",
    },
    match: {
      title: "你们互相喜欢！",
      body: "你们都喜欢对方。现在就去 Met 聊聊吧。",
    },
  },
  ar: {
    like: { title: "هناك من أعجب بك", body: "افتح قسم المواعدة لتعرف من هو." },
    nearby: {
      title: "شخص قريب يستخدم Met",
      body: "افتح قسم المواعدة لاكتشاف أشخاص قريبين منك.",
    },
    match: {
      title: "إعجاب متبادل!",
      body: "أعجب كل منكما بالآخر. ابدآ الدردشة على Met.",
    },
  },
  th: {
    like: { title: "มีคนกดถูกใจคุณ", body: "เปิดส่วนหาคู่เพื่อดูว่าเป็นใคร" },
    nearby: {
      title: "มีคนใกล้คุณกำลังใช้ Met",
      body: "เปิดส่วนหาคู่เพื่อพบผู้คนใกล้คุณ",
    },
    match: {
      title: "คุณถูกใจกันและกัน!",
      body: "ทั้งคู่ถูกใจกันแล้ว เริ่มแชทบน Met ได้เลย",
    },
  },
};

export function getDatingPushCopy(
  kind: DatingPushKind,
  locale: string | null | undefined,
): Copy {
  const language = (locale ?? "en").trim().toLowerCase().split(/[-_]/)[0];
  return (COPY[language] ?? COPY.en)[kind];
}
