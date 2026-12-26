; REANIMAT.COM: мышь KTSerg (порт D4h). Ставится на версию для РДС и МикроДОС
; (загрузчик 4000h переносит код в 7700h), сразу за её кодом.
; Мышь двигает курсор самой программы, клавиши и джойстик работают как прежде.
; Левая кнопка - щелчок (как клавиша программы), на «+» и «-» её можно держать.
; Правая не занята: отмена операции, как и была, только с УС, чтобы не прервать её случайно.
        ORG  7757h
KSCAN   EQU  1054h              ; опрос клавиш -> KEY
KEY     EQU  10C5h
KCLICK  EQU  0FBh               ; код «щелчка»
CURXY   EQU  05B4h              ; курсор: Y низа (0..EA), X (0..F8), шаг 2
CURX    EQU  04B6h              ; нарисовать или стереть курсор (XRA)

; Главный цикл (было CALL 1054 в 01D8).
mmain:  CALL scan
        RNZ                     ; мыши нет
        MVI  A,1
        CALL mget
        ANI  0FEh               ; клавиши сверяют край на равенство: только чётные
        CPI  0F9h
        JC   mm1
        MVI  A,0F8h
mm1:    MOV  H,A
        MVI  A,2
        CALL mget
        SUI  0Dh                ; остриё стрелки - на 13 строк выше низа
        JNC  mm2
        XRA  A
mm2:    ANI  0FEh
        CPI  0EBh
        JC   mm3
        MVI  A,0EAh
mm3:    MOV  L,A
        XCHG
        LHLD mlast
        MOV  A,H
        CMP  D
        JNZ  mm4
        MOV  A,L
        CMP  E
        JZ   mbut               ; не двигалась - курсор ведут клавиши
mm4:    XCHG
        SHLD mlast
        PUSH H
        CALL CURX
        POP  H
        SHLD CURXY
        CALL CURX
mbut:   CALL mleft
        LXI  H,mprev
        CMP  M                  ; щелчок - по нажатию, не по удержанию
        MOV  M,A
        RZ
        ORA  A
        RZ
click:  MVI  A,KCLICK
        STA  KEY
        RET

; Повтор «+» и «-» (было CALL 1054 в 045D и 049A).
mhold:  CALL scan
        RNZ
        CALL mleft
        RZ
        JMP  click

mleft:  CALL mbtn
        ANI  1
        RET
; Код клавиши гасим сами: при дребезге 1054 оставляет прежний, и щелчок
; повторился бы.
scan:   MVI  A,0FFh
        STA  KEY
        CALL KSCAN              ; и дальше - есть ли мышь
mid:    MVI  A,0Fh              ; Z - мышь есть
        CALL mget
        CPI  6Dh
        RET
mbtn:   MVI  A,8                ; кнопки
mget:   OUT  0D4h
        IN   0D4h
        RET
mlast:  .dw  0FFFFh
mprev:  .db  1                  ; кнопка могла быть нажата ещё при запуске
mend:
