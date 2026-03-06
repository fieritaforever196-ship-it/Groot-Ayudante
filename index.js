const { Client, GatewayIntentBits, SlashCommandBuilder, Routes, PermissionFlagsBits } = require('discord.js');
const { REST } = require('@discordjs/rest');
const { joinVoiceChannel, createAudioPlayer, createAudioResource, AudioPlayerStatus, VoiceConnectionStatus, entersState } = require('@discordjs/voice');
const play = require('play-dl');
require('dotenv').config();

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.MessageContent,
  ],
});

// CONFIGURACIÓN CON TUS IDS
const LOG_CHANNEL_ID = '1479348370987421747';
const STAFF_ROLE_ID = '1479374613778665685';
const TICKET_CATEGORY_ID = '1479350466281341011';

// COMANDOS SLASH
const commands = [
  new SlashCommandBuilder()
    .setName('play')
    .setDescription('Reproduce música en tu canal de voz')
    .addStringOption(option => option.setName('url').setDescription('URL o nombre de la canción').setRequired(true)),

  new SlashCommandBuilder()
    .setName('rename')
    .setDescription('Renombra un ticket (solo staff)')
    .addStringOption(option => option.setName('nuevo_nombre').setDescription('Nuevo nombre del canal').setRequired(true)),

  new SlashCommandBuilder()
    .setName('ticket')
    .setDescription('Abre un nuevo ticket'),

  new SlashCommandBuilder()
    .setName('close')
    .setDescription('Cierra el ticket actual (solo staff)'),
].map(cmd => cmd.toJSON());

// Registrar comandos
const rest = new REST({ version: '10' }).setToken(process.env.TOKEN);
(async () => {
  try {
    console.log('Registrando comandos...');
    await rest.put(Routes.applicationCommands(process.env.CLIENT_ID), { body: commands });
    console.log('Comandos registrados ✅');
  } catch (err) {
    console.error(err);
  }
})();

// BIENVENIDA
client.on('guildMemberAdd', member => {
  const channel = member.guild.channels.cache.find(ch => ch.name === 'general');
  if (channel) channel.send(`¡Bienvenido, ${member.user.username}! 🎉`);
});

// LOGGING: mensajes eliminados
client.on('messageDelete', message => {
  if (!message.guild) return;
  const logChannel = message.guild.channels.cache.get(LOG_CHANNEL_ID);
  if (!logChannel) return;
  logChannel.send(`🗑️ **${message.author.tag}** borró un mensaje en ${message.channel}: "${message.content}"`);
});

// LOGGING: mensajes editados
client.on('messageUpdate', (oldMessage, newMessage) => {
  if (!oldMessage.guild) return;
  const logChannel = oldMessage.guild.channels.cache.get(LOG_CHANNEL_ID);
  if (!logChannel) return;
  if (oldMessage.content === newMessage.content) return;
  logChannel.send(`✏️ **${oldMessage.author.tag}** editó un mensaje en ${oldMessage.channel}:\nDe: "${oldMessage.content}"\nA: "${newMessage.content}"`);
});

// COMANDOS SLASH
client.on('interactionCreate', async interaction => {
  if (!interaction.isChatInputCommand()) return;

  // /play
  if (interaction.commandName === 'play') {
    const url = interaction.options.getString('url');
    const voiceChannel = interaction.member.voice.channel;
    if (!voiceChannel) return interaction.reply('❌ Debes estar en un canal de voz para reproducir música.');

    await interaction.reply(`🎵 Reproduciendo: ${url}`);

    const connection = joinVoiceChannel({
      channelId: voiceChannel.id,
      guildId: voiceChannel.guild.id,
      adapterCreator: voiceChannel.guild.voiceAdapterCreator,
    });

    try {
      await entersState(connection, VoiceConnectionStatus.Ready, 20_000);
    } catch (error) {
      console.error(error);
      return interaction.followUp('❌ No se pudo conectar al canal de voz.');
    }

    const stream = await play.stream(url);
    const resource = createAudioResource(stream.stream, { inputType: stream.type });
    const player = createAudioPlayer();

    player.play(resource);
    connection.subscribe(player);

    player.on(AudioPlayerStatus.Idle, () => connection.destroy());
    player.on('error', error => {
      console.error(error);
      connection.destroy();
    });
  }

  // /rename
  if (interaction.commandName === 'rename') {
    const nuevoNombre = interaction.options.getString('nuevo_nombre');
    if (!interaction.member.roles.cache.has(STAFF_ROLE_ID))
      return interaction.reply('❌ No tienes permisos para usar este comando.');

    const channel = interaction.channel;
    await channel.setName(nuevoNombre);
    interaction.reply(`✅ El canal ha sido renombrado a **${nuevoNombre}**`);
  }

  // /ticket
  if (interaction.commandName === 'ticket') {
    const guild = interaction.guild;
    const existingTicket = guild.channels.cache.find(ch => ch.name === `ticket-${interaction.user.username.toLowerCase()}`);
    if (existingTicket) return interaction.reply('❌ Ya tienes un ticket abierto.');

    const ticketChannel = await guild.channels.create({
      name: `ticket-${interaction.user.username}`,
      type: 0,
      parent: TICKET_CATEGORY_ID,
      permissionOverwrites: [
        { id: guild.roles.everyone, deny: [PermissionFlagsBits.ViewChannel] },
        { id: interaction.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages] },
        { id: STAFF_ROLE_ID, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages] },
      ],
    });

    ticketChannel.send(`👋 ${interaction.user}, tu ticket ha sido creado. Staff atenderá pronto.`);
    interaction.reply({ content: `✅ Tu ticket ha sido creado: ${ticketChannel}`, ephemeral: true });
  }

  // /close
  if (interaction.commandName === 'close') {
    if (!interaction.member.roles.cache.has(STAFF_ROLE_ID))
      return interaction.reply('❌ No tienes permisos para cerrar tickets.');

    const channel = interaction.channel;
    if (!channel.name.startsWith('ticket-')) return interaction.reply('❌ Este canal no es un ticket.');

    await channel.delete();
  }
});

client.once('ready', () => {
  console.log(`${client.user.tag} está en línea ✅`);
});

client.login(MTQ3OTM1MDQ2NjI4MTM0MTAxMQ.GxM6zH.aU19DWUe3rLpbIRGpsK3mxGz7wsZSWNR6xeE9M);