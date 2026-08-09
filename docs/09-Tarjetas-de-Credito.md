# Tarjetas de crédito

Una tarjeta es una cuenta con `kind: credit-card`. Conserva el mismo saldo derivado que el resto de cuentas: una compra es un gasto y deja el saldo de la tarjeta más negativo; un pago se registra mediante una transferencia desde la cuenta que entrega el dinero hacia la tarjeta. Por ello el pago no se duplica como gasto ni altera el consolidado.

La tarjeta exige límite de crédito, día de cierre, día de vencimiento y porcentaje de pago mínimo. La pantalla Tarjetas deriva deuda, línea disponible y pago mínimo desde esos datos y los movimientos vigentes. Los días se limitan a 1–28 para que todos los ciclos sean válidos.

Un gasto en una tarjeta puede registrar de 2 a 60 cuotas. El gasto completo se reconoce en la fecha de compra —también consume la línea de crédito completa— y las cuotas se muestran como recordatorio de su importe mensual. No se generan gastos duplicados para cada cuota.
