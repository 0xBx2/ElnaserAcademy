-- حجز ذري للرسالة قبل الإرسال: عمود وقت الحجز + حالة sending.
-- من غيره، أكتر من Worker بياخدوا نفس الرسالة ويبعتوها مرتين.
ALTER TABLE "OutboundMessage" ADD COLUMN "claimedAt" DATETIME;
