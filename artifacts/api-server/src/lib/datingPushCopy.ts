type DatingPushKind =
  | "like"
  | "nearby"
  | "match"
  | "photoVerificationApproved"
  | "photoVerificationRejected"
  | "governmentIdVerificationApproved"
  | "governmentIdVerificationRejected";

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
      body: "Enjoy getting to know each other. If you meet, tap End meeting afterward to leave a private review.",
    },
    photoVerificationApproved: {
      title: "Dating photo review complete",
      body: "Your Dating photos were approved. Open Dating settings to see your status.",
    },
    photoVerificationRejected: {
      title: "Dating photo review complete",
      body: "Your Dating photos were not approved. Open Dating settings to see the review note.",
    },
    governmentIdVerificationApproved: {
      title: "Dating ID review complete",
      body: "Your ID review was approved. Open Dating settings to see your status.",
    },
    governmentIdVerificationRejected: {
      title: "Dating ID review complete",
      body: "Your ID review needs another try. Open Dating settings to see the note.",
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
      body: "Disfrutad de conoceros. Si quedáis, pulsa «Terminar encuentro» al acabar para dejar una reseña privada.",
    },
    photoVerificationApproved: {
      title: "Revisión de fotos de Citas completada",
      body: "Tus fotos de Citas fueron aprobadas. Abre los ajustes de Citas para ver el estado.",
    },
    photoVerificationRejected: {
      title: "Revisión de fotos de Citas completada",
      body: "Tus fotos de Citas no fueron aprobadas. Abre los ajustes de Citas para ver la nota.",
    },
    governmentIdVerificationApproved: {
      title: "Revisión de identidad de Citas completada",
      body: "Tu revisión de identidad fue aprobada. Abre los ajustes de Citas para ver el estado.",
    },
    governmentIdVerificationRejected: {
      title: "Revisión de identidad de Citas completada",
      body: "Debes volver a enviar tu documento. Abre los ajustes de Citas para ver la nota.",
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
      body: "Prenez le temps de faire connaissance. Si vous vous rencontrez, appuyez sur « Terminer la rencontre » après pour laisser un avis privé.",
    },
    photoVerificationApproved: {
      title: "Vérification des photos Rencontres terminée",
      body: "Vos photos Rencontres ont été approuvées. Ouvrez les réglages Rencontres pour voir le statut.",
    },
    photoVerificationRejected: {
      title: "Vérification des photos Rencontres terminée",
      body: "Vos photos Rencontres n'ont pas été approuvées. Ouvrez les réglages Rencontres pour voir la note.",
    },
    governmentIdVerificationApproved: {
      title: "Vérification d'identité Rencontres terminée",
      body: "Votre vérification a été approuvée. Ouvrez les réglages Rencontres pour voir le statut.",
    },
    governmentIdVerificationRejected: {
      title: "Vérification d'identité Rencontres terminée",
      body: "Veuillez réessayer. Ouvrez les réglages Rencontres pour lire la note.",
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
      body: "Aproveitem para se conhecer. Se vocês se encontrarem, toquem em “Encerrar encontro” depois para deixar uma avaliação privada.",
    },
    photoVerificationApproved: {
      title: "Revisão das fotos de Dating concluída",
      body: "Suas fotos de Dating foram aprovadas. Abra as configurações de Dating para ver o status.",
    },
    photoVerificationRejected: {
      title: "Revisão das fotos de Dating concluída",
      body: "Suas fotos de Dating não foram aprovadas. Abra as configurações de Dating para ver a observação.",
    },
    governmentIdVerificationApproved: {
      title: "Revisão de identidade do Dating concluída",
      body: "Sua revisão de identidade foi aprovada. Abra as configurações do Dating para ver o status.",
    },
    governmentIdVerificationRejected: {
      title: "Revisão de identidade do Dating concluída",
      body: "Envie seu documento novamente. Abra as configurações do Dating para ver a observação.",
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
      body: "Leer elkaar rustig kennen. Als jullie afspreken, tik daarna op ‘Ontmoeting beëindigen’ voor een privébeoordeling.",
    },
    photoVerificationApproved: {
      title: "Dating-fotobeoordeling afgerond",
      body: "Je Dating-foto's zijn goedgekeurd. Open de Dating-instellingen om je status te bekijken.",
    },
    photoVerificationRejected: {
      title: "Dating-fotobeoordeling afgerond",
      body: "Je Dating-foto's zijn niet goedgekeurd. Open de Dating-instellingen om de opmerking te bekijken.",
    },
    governmentIdVerificationApproved: {
      title: "Dating-ID-controle afgerond",
      body: "Je ID-controle is goedgekeurd. Open de Dating-instellingen voor je status.",
    },
    governmentIdVerificationRejected: {
      title: "Dating-ID-controle afgerond",
      body: "Probeer het opnieuw. Open de Dating-instellingen om de toelichting te bekijken.",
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
      body: "Узнавайте друг друга без спешки. Если встретитесь, нажмите «Завершить встречу», чтобы оставить личный отзыв.",
    },
    photoVerificationApproved: {
      title: "Проверка фото для знакомств завершена",
      body: "Ваши фото для знакомств одобрены. Откройте настройки знакомств, чтобы увидеть статус.",
    },
    photoVerificationRejected: {
      title: "Проверка фото для знакомств завершена",
      body: "Ваши фото для знакомств не одобрены. Откройте настройки знакомств, чтобы прочитать примечание.",
    },
    governmentIdVerificationApproved: {
      title: "Проверка документа для знакомств завершена",
      body: "Проверка документа одобрена. Откройте настройки знакомств, чтобы увидеть статус.",
    },
    governmentIdVerificationRejected: {
      title: "Проверка документа для знакомств завершена",
      body: "Попробуйте отправить документ ещё раз. Откройте настройки знакомств, чтобы прочитать примечание.",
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
      body: "Hãy dành thời gian tìm hiểu nhau. Nếu gặp mặt, hãy nhấn “Kết thúc cuộc gặp” sau đó để gửi đánh giá riêng tư.",
    },
    photoVerificationApproved: {
      title: "Đã hoàn tất xét duyệt ảnh hẹn hò",
      body: "Ảnh hẹn hò của bạn đã được duyệt. Mở cài đặt Hẹn hò để xem trạng thái.",
    },
    photoVerificationRejected: {
      title: "Đã hoàn tất xét duyệt ảnh hẹn hò",
      body: "Ảnh hẹn hò của bạn chưa được duyệt. Mở cài đặt Hẹn hò để xem ghi chú.",
    },
    governmentIdVerificationApproved: {
      title: "Đã hoàn tất xét duyệt giấy tờ hẹn hò",
      body: "Giấy tờ của bạn đã được duyệt. Mở cài đặt Hẹn hò để xem trạng thái.",
    },
    governmentIdVerificationRejected: {
      title: "Đã hoàn tất xét duyệt giấy tờ hẹn hò",
      body: "Vui lòng thử lại. Mở cài đặt Hẹn hò để xem ghi chú.",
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
      body: "慢慢了解彼此。如果你们见面，结束后请点“结束见面”留下私密评价。",
    },
    photoVerificationApproved: {
      title: "约会照片审核已完成",
      body: "你的约会照片已通过审核。打开约会设置查看状态。",
    },
    photoVerificationRejected: {
      title: "约会照片审核已完成",
      body: "你的约会照片未通过审核。打开约会设置查看说明。",
    },
    governmentIdVerificationApproved: {
      title: "约会身份审核已完成",
      body: "你的证件审核已通过。打开约会设置查看状态。",
    },
    governmentIdVerificationRejected: {
      title: "约会身份审核已完成",
      body: "请重新提交证件。打开约会设置查看说明。",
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
      body: "استمتعا بالتعرف إلى بعضكما. إذا التقيتما، اضغطا على «إنهاء اللقاء» بعده لكتابة تقييم خاص.",
    },
    photoVerificationApproved: {
      title: "اكتملت مراجعة صور التعارف",
      body: "تمت الموافقة على صور التعارف. افتح إعدادات التعارف لمعرفة الحالة.",
    },
    photoVerificationRejected: {
      title: "اكتملت مراجعة صور التعارف",
      body: "لم تتم الموافقة على صور التعارف. افتح إعدادات التعارف لقراءة الملاحظة.",
    },
    governmentIdVerificationApproved: {
      title: "اكتملت مراجعة الهوية في المواعدة",
      body: "تمت الموافقة على مراجعة الهوية. افتح إعدادات المواعدة لمعرفة الحالة.",
    },
    governmentIdVerificationRejected: {
      title: "اكتملت مراجعة الهوية في المواعدة",
      body: "يرجى المحاولة مرة أخرى. افتح إعدادات المواعدة لقراءة الملاحظة.",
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
      body: "ค่อย ๆ ทำความรู้จักกัน หากได้พบกัน อย่าลืมกด “จบการพบกัน” หลังจากนั้นเพื่อเขียนรีวิวแบบส่วนตัว",
    },
    photoVerificationApproved: {
      title: "ตรวจสอบรูปโปรไฟล์หาคู่เสร็จแล้ว",
      body: "รูปโปรไฟล์หาคู่ของคุณผ่านการอนุมัติแล้ว เปิดการตั้งค่าหาคู่เพื่อดูสถานะ",
    },
    photoVerificationRejected: {
      title: "ตรวจสอบรูปโปรไฟล์หาคู่เสร็จแล้ว",
      body: "รูปโปรไฟล์หาคู่ของคุณยังไม่ได้รับอนุมัติ เปิดการตั้งค่าหาคู่เพื่ออ่านหมายเหตุ",
    },
    governmentIdVerificationApproved: {
      title: "ตรวจสอบเอกสารยืนยันตัวตนเสร็จแล้ว",
      body: "เอกสารของคุณได้รับการอนุมัติ เปิดการตั้งค่าหาคู่เพื่อดูสถานะ",
    },
    governmentIdVerificationRejected: {
      title: "ตรวจสอบเอกสารยืนยันตัวตนเสร็จแล้ว",
      body: "โปรดลองส่งเอกสารอีกครั้ง เปิดการตั้งค่าหาคู่เพื่ออ่านหมายเหตุ",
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
