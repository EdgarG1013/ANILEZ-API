## Descripción
<!-- Describe brevemente los cambios que introduce este Pull Request y por qué son necesarios. -->

## Tipo de Cambio
<!-- Marca con una [x] la opción que corresponda: -->
- [ ] Nueva funcionalidad
- [ ] Corrección de error
- [ ] Seguridad
- [ ] Refactor (sin cambios en la API pública)
- [ ] Documentación
- [ ] Configuración / dependencias

## ¿Cómo se probó?
<!-- Describe las pruebas realizadas para verificar tus cambios. Incluye instrucciones para que el revisor pueda reproducirlas. -->

- [ ] **Pruebas unitarias / integración**
- [ ] **Pruebas manuales**

## Checklist

- [ ] El CI pasa (tipos, lint, tests, build y verificación para Vercel)
- [ ] Agregué o actualicé tests si cambia la lógica
- [ ] **Migraciones:** si hay una nueva en `prisma/migrations`, se aplica con `prisma migrate deploy` antes de desplegar
- [ ] **Variables de entorno:** si hay nuevas, están en `src/config/entorno.ts`, `.env.example`, el README y Vercel
- [ ] **Compatibilidad:** si cambia el formato de una respuesta, el PR del frontend está enlazado: <!-- EdgarG1013/ANILEZ#… -->
