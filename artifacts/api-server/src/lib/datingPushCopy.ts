type DatingPushKind =
  | "like"
  | "nearby"
  | "match"
  | "photoVerificationApproved"
  | "photoVerificationRejected";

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
    photoVerificationApproved: {
      title: "Dating photo review complete",
      body: "Your Dating photos were approved. Open Dating settings to see your status.",
    },
    photoVerificationRejected: {
      title: "Dating photo review complete",
      body: "Your Dating photos were not approved. Open Dating settings to see the review note.",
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
    photoVerificationApproved: {
      title: "Revisión de fotos de Citas completada",
      body: "Tus fotos de Citas fueron aprobadas. Abre los ajustes de Citas para ver el estado.",
    },
    photoVerificationRejected: {
      title: "Revisión de fotos de Citas completada",
      body: "Tus fotos de Citas no fueron aprobadas. Abre los ajustes de Citas para ver la nota.",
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
    photoVerificationApproved: {
      title: "Vérification des photos Rencontres terminée",
      body: "Vos photos Rencontres ont été approuvées. Ouvrez les réglages Rencontres pour voir le statut.",
    },
    photoVerificationRejected: {
      title: "Vérification des photos Rencontres terminée",
      body: "Vos photos Rencontres n'ont pas été approuvées. Ouvrez les réglages Rencontres pour voir la note.",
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
    photoVerificationApproved: {
      title: "Revisão das fotos de Dating concluída",
      body: "Suas fotos de Dating foram aprovadas. Abra as configurações de Dating para ver o status.",
    },
    photoVerificationRejected: {
      title: "Revisão das fotos de Dating concluída",
      body: "Suas fotos de Dating não foram aprovadas. Abra as configurações de Dating para ver a observação.",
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
    photoVerificationApproved: {
      title: "Dating-fotobeoordeling afgerond",
      body: "Je Dating-foto's zijn goedgekeurd. Open de Dating-instellingen om je status te bekijken.",
    },
    photoVerificationRejected: {
      title: "Dating-fotobeoordeling afgerond",
      body: "Je Dating-foto's zijn niet goedgekeurd. Open de Dating-instellingen om de opmerking te bekijken.",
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
    photoVerificationApproved: {
      title: "Проверка фото для знакомств завершена",
      body: "Ваши фото для знакомств одобрены. Откройте настройки знакомств, чтобы увидеть статус.",
    },
    photoVerificationRejected: {
      title: "Проверка фото для знакомств завершена",
      body: "Ваши фото для знакомств не одобрены. Откройте настройки знакомств, чтобы прочитать примечание.",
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
    photoVerificationApproved: {
      title: "Đã hoàn tất xét duyệt ảnh hẹn hò",
      body: "Ảnh hẹn hò của bạn đã được duyệt. Mở cài đặt Hẹn hò để xem trạng thái.",
    },
    photoVerificationRejected: {
      title: "Đã hoàn tất xét duyệt ảnh hẹn hò",
      body: "Ảnh hẹn hò của bạn chưa được duyệt. Mở cài đặt Hẹn hò để xem ghi chú.",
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
    photoVerificationApproved: {
      title: "约会照片审核已完成",
      body: "你的约会照片已通过审核。打开约会设置查看状态。",
    },
    photoVerificationRejected: {
      title: "约会照片审核已完成",
      body: "你的约会照片未通过审核。打开约会设置查看说明。",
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
    photoVerificationApproved: {
      title: "اكتملت مراجعة صور التعارف",
      body: "تمت الموافقة على صور التعارف. افتح إعدادات التعارف لمعرفة الحالة.",
    },
    photoVerificationRejected: {
      title: "اكتملت مراجعة صور التعارف",
      body: "لم تتم الموافقة على صور التعارف. افتح إعدادات التعارف لقراءة الملاحظة.",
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
    photoVerificationApproved: {
      title: "ตรวจสอบรูปโปรไฟล์หาคู่เสร็จแล้ว",
      body: "รูปโปรไฟล์หาคู่ของคุณผ่านการอนุมัติแล้ว เปิดการตั้งค่าหาคู่เพื่อดูสถานะ",
    },
    photoVerificationRejected: {
      title: "ตรวจสอบรูปโปรไฟล์หาคู่เสร็จแล้ว",
      body: "รูปโปรไฟล์หาคู่ของคุณยังไม่ได้รับอนุมัติ เปิดการตั้งค่าหาคู่เพื่ออ่านหมายเหตุ",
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
