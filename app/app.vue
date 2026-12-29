<script setup lang="ts">

	const factory = useFactoryStore()

	onMounted(() => {

		// Charger la sauvegarde locale si présente

		const saved = localStorage.getItem('civ_factory_save')
		if (saved) {

			factory.$patch(JSON.parse(saved))
			factory.processOfflineProgress()
		}

		// Boucle de simulation toutes les 500 ms (2 ticks/sec)

		const tickInterval = setInterval(() => {
			factory.tick(0.5)
		}, 500)

		// Sauvegarde automatique toutes les 10 secondes

		const saveInterval = setInterval(() => {
			localStorage.setItem('civ_factory_save', JSON.stringify(factory.$state))
		}, 10000)

		onUnmounted(() => {			
			clearInterval(tickInterval)
			clearInterval(saveInterval)
		})
	})
</script>

<template>
</template>
